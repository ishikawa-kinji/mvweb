package watcher

import (
	"context"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/fsnotify/fsnotify"

	"mvweb/internal/projects"
)

const (
	defaultSuppressWindow = 1500 * time.Millisecond
	defaultDebounceWindow = 350 * time.Millisecond
)

type watchedProject struct {
	id   string
	root string
}

// Watcher monitors project directories for external modifications via fsnotify
// while suppressing mvweb's own writes and batching bursts per project.
type Watcher struct {
	projMgr  *projects.Manager
	onChange func(projectID string, relPaths []string)

	fsWatcher      *fsnotify.Watcher
	suppressWindow time.Duration
	debounceWindow time.Duration

	mu          sync.Mutex
	roots       []watchedProject
	suppressed  map[string]time.Time // cleaned abs path -> expiry
	suppProject map[string]time.Time // cleaned project root -> expiry (for full rollbacks/pulls)
	pending     map[string]map[string]bool
	timers      map[string]*time.Timer
	closed      bool
}

// New constructs a Watcher tied to projMgr and invoking onChange on debounced external edits.
func New(projMgr *projects.Manager, onChange func(projectID string, relPaths []string)) (*Watcher, error) {
	fsw, err := fsnotify.NewWatcher()
	if err != nil {
		return nil, err
	}
	return &Watcher{
		projMgr:        projMgr,
		onChange:       onChange,
		fsWatcher:      fsw,
		suppressWindow: defaultSuppressWindow,
		debounceWindow: defaultDebounceWindow,
		roots:          []watchedProject{},
		suppressed:     map[string]time.Time{},
		suppProject:    map[string]time.Time{},
		pending:        map[string]map[string]bool{},
		timers:         map[string]*time.Timer{},
	}, nil
}

// Start registers all discovered project directories and runs the fsnotify event loop until ctx is cancelled.
func (w *Watcher) Start(ctx context.Context) error {
	list, err := w.projMgr.ListProjects()
	if err != nil {
		return err
	}
	for _, info := range list {
		root, rErr := w.projMgr.ProjectRoot(info.ID)
		if rErr != nil {
			continue
		}
		w.AddProject(info.ID, root)
	}

	go w.loop(ctx)
	return nil
}

// AddProject registers a project's relevant subdirectories with fsnotify.
func (w *Watcher) AddProject(projectID, root string) {
	absRoot, err := filepath.Abs(root)
	if err != nil {
		absRoot = root
	}
	cleanRoot := filepath.Clean(absRoot)

	w.mu.Lock()
	found := false
	for _, wp := range w.roots {
		if wp.id == projectID {
			found = true
			break
		}
	}
	if !found {
		w.roots = append(w.roots, watchedProject{id: projectID, root: cleanRoot})
	}
	w.mu.Unlock()

	dirs := []string{
		cleanRoot,
		filepath.Join(cleanRoot, "data"),
		filepath.Join(cleanRoot, "js"),
		filepath.Join(cleanRoot, "js", "plugins"),
	}
	for cat := range projects.AllowedImageCategories {
		dirs = append(dirs, filepath.Join(cleanRoot, "img", cat))
	}
	for cat := range projects.AllowedAudioCategories {
		dirs = append(dirs, filepath.Join(cleanRoot, "audio", cat))
	}
	for _, d := range dirs {
		if fi, statErr := os.Stat(d); statErr == nil && fi.IsDir() {
			_ = w.fsWatcher.Add(d)
		}
	}
}

// MarkSelfWrite suppresses watcher notifications for projectRoot/relPath briefly.
func (w *Watcher) MarkSelfWrite(projectRoot, relPath string) {
	abs, err := filepath.Abs(filepath.Join(projectRoot, filepath.FromSlash(relPath)))
	if err != nil {
		return
	}
	w.mu.Lock()
	w.suppressed[filepath.Clean(abs)] = time.Now().Add(w.suppressWindow)
	w.mu.Unlock()
}

// MarkProjectSelfWrite suppresses watcher notifications for an entire project briefly
// (used around full-project rollback or git pull notifications already broadcast directly).
func (w *Watcher) MarkProjectSelfWrite(projectRoot string) {
	abs, err := filepath.Abs(projectRoot)
	if err != nil {
		return
	}
	w.mu.Lock()
	w.suppProject[filepath.Clean(abs)] = time.Now().Add(w.suppressWindow)
	w.mu.Unlock()
}

// Close shuts down the watcher and cancels pending debounce timers.
func (w *Watcher) Close() error {
	w.mu.Lock()
	w.closed = true
	for id, t := range w.timers {
		t.Stop()
		delete(w.timers, id)
	}
	w.mu.Unlock()
	return w.fsWatcher.Close()
}

func (w *Watcher) loop(ctx context.Context) {
	for {
		select {
		case <-ctx.Done():
			_ = w.Close()
			return
		case ev, ok := <-w.fsWatcher.Events:
			if !ok {
				return
			}
			w.handleEvent(ev)
		case _, ok := <-w.fsWatcher.Errors:
			if !ok {
				return
			}
		}
	}
}

func (w *Watcher) handleEvent(ev fsnotify.Event) {
	if ev.Op&(fsnotify.Write|fsnotify.Create|fsnotify.Remove|fsnotify.Rename) == 0 {
		return
	}
	name := filepath.Clean(ev.Name)
	base := filepath.Base(name)
	if strings.HasPrefix(base, ".mvweb-tmp-") || strings.HasSuffix(base, "~") {
		return
	}

	projID, projRoot, rel, ok := w.matchProject(name)
	if !ok || rel == "" || rel == "." {
		return
	}
	// Ignore .git, save/, and node_modules
	if shouldIgnoreRel(rel) {
		return
	}
	// Watch newly created subdirectories (like img/pictures or js/plugins).
	if ev.Op&fsnotify.Create != 0 {
		if fi, err := os.Stat(name); err == nil && fi.IsDir() {
			if rel == "data" || rel == "js" || rel == "js/plugins" || strings.HasPrefix(rel, "img/") || strings.HasPrefix(rel, "audio/") {
				_ = w.fsWatcher.Add(name)
			}
			return
		}
	}

	// Only emit changes for files MV / mvweb cares about.
	if !isRelevantFile(rel) {
		return
	}

	if w.isSuppressed(projRoot, name) {
		return
	}

	w.enqueue(projID, rel)
}

func (w *Watcher) matchProject(absPath string) (id, root, rel string, ok bool) {
	w.mu.Lock()
	roots := append([]watchedProject(nil), w.roots...)
	w.mu.Unlock()

	for _, wp := range roots {
		r, err := filepath.Rel(wp.root, absPath)
		if err != nil {
			continue
		}
		if r == ".." || strings.HasPrefix(r, ".."+string(os.PathSeparator)) {
			continue
		}
		return wp.id, wp.root, filepath.ToSlash(r), true
	}
	return "", "", "", false
}

func shouldIgnoreRel(rel string) bool {
	return rel == ".git" ||
		strings.HasPrefix(rel, ".git/") ||
		rel == "save" ||
		strings.HasPrefix(rel, "save/")
}

func isRelevantFile(rel string) bool {
	if rel == "mvweb.json" || rel == "js/plugins.js" {
		return true
	}
	if strings.HasPrefix(rel, "data/") && strings.HasSuffix(strings.ToLower(rel), ".json") {
		return true
	}
	if strings.HasPrefix(rel, "js/plugins/") && strings.HasSuffix(strings.ToLower(rel), ".js") {
		return true
	}
	if strings.HasPrefix(rel, "img/") && strings.HasSuffix(strings.ToLower(rel), ".png") {
		return true
	}
	if strings.HasPrefix(rel, "audio/") {
		l := strings.ToLower(rel)
		return strings.HasSuffix(l, ".ogg") || strings.HasSuffix(l, ".m4a")
	}
	return false
}

func (w *Watcher) isSuppressed(projRoot, absFile string) bool {
	now := time.Now()
	w.mu.Lock()
	defer w.mu.Unlock()

	if exp, ok := w.suppProject[projRoot]; ok {
		if now.Before(exp) {
			return true
		}
		delete(w.suppProject, projRoot)
	}
	if exp, ok := w.suppressed[absFile]; ok {
		if now.Before(exp) {
			return true
		}
		delete(w.suppressed, absFile)
	}
	return false
}

func (w *Watcher) enqueue(projectID, rel string) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.closed {
		return
	}
	if w.pending[projectID] == nil {
		w.pending[projectID] = map[string]bool{}
	}
	w.pending[projectID][rel] = true
	if t, ok := w.timers[projectID]; ok {
		t.Stop()
	}
	w.timers[projectID] = time.AfterFunc(w.debounceWindow, func() {
		w.flush(projectID)
	})
}

func (w *Watcher) flush(projectID string) {
	w.mu.Lock()
	set := w.pending[projectID]
	delete(w.pending, projectID)
	delete(w.timers, projectID)
	closed := w.closed
	w.mu.Unlock()

	if closed || len(set) == 0 || w.onChange == nil {
		return
	}
	files := make([]string, 0, len(set))
	for f := range set {
		files = append(files, f)
	}
	sort.Strings(files)
	w.onChange(projectID, files)
}
