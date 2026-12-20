package collab

import (
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"

	"mvweb/internal/db"
)

const (
	writeWait         = 10 * time.Second
	pongWait          = 60 * time.Second
	pingPeriod        = 30 * time.Second
	maxMessageBytes   = 4 << 20 // 4 MiB
	maxYjsUpdateBytes = 2 << 20 // 2 MiB decoded
	maxRoomUpdates    = 500
	clientSendCap     = 128
)

var userColors = []string{
	"#6366f1", // indigo
	"#10b981", // emerald
	"#f59e0b", // amber
	"#ec4899", // pink
	"#06b6d4", // cyan
	"#f97316", // orange
	"#8b5cf6", // violet
	"#14b8a6", // teal
}

// CursorPos describes a user's live tile cursor inside a Map Editor canvas.
type CursorPos struct {
	File string `json:"file"`
	X    int    `json:"x"`
	Y    int    `json:"y"`
	Mode string `json:"mode,omitempty"`
}

// PresenceUser describes an online WebSocket client connected to a project.
type PresenceUser struct {
	ClientID    string     `json:"clientId"`
	UserID      int64      `json:"userId"`
	Username    string     `json:"username"`
	DisplayName string     `json:"displayName"`
	Role        string     `json:"role"`
	Color       string     `json:"color"`
	ActiveTab   string     `json:"activeTab"`
	ActiveFile  string     `json:"activeFile"`
	Editing     bool       `json:"editing"`
	Cursor      *CursorPos `json:"cursor,omitempty"`
}

// WireMessage is the JSON envelope exchanged over /api/v1/projects/{projectId}/ws.
type WireMessage struct {
	Type         string         `json:"type"`
	ClientID     string         `json:"clientId,omitempty"`
	SelfClientID string         `json:"selfClientId,omitempty"`
	Users        []PresenceUser `json:"users,omitempty"`
	ActiveTab    string         `json:"activeTab,omitempty"`
	ActiveFile   string         `json:"activeFile,omitempty"`
	Editing      *bool          `json:"editing,omitempty"`
	Cursor       *CursorPos     `json:"cursor,omitempty"`
	DocKey       string         `json:"docKey,omitempty"`
	Update       string         `json:"update,omitempty"`
	Updates      []string       `json:"updates,omitempty"`
	IsSeeder     bool           `json:"isSeeder,omitempty"`
	Files        []string       `json:"files,omitempty"`
	SavedBy      string         `json:"savedBy,omitempty"`
	CommitHash   string         `json:"commitHash,omitempty"`
	Message      string         `json:"message,omitempty"`
}

type yjsRoom struct {
	members map[*Client]bool
	updates []string
}

type projectState struct {
	clients map[*Client]bool
	rooms   map[string]*yjsRoom
}

// Client represents a single authenticated WebSocket connection inside a project.
type Client struct {
	hub       *Hub
	projectID string
	conn      *websocket.Conn
	send      chan []byte
	state     PresenceUser
	rooms     map[string]bool
	closeOnce sync.Once
}

// Hub coordinates project-scoped presence, soft-lock tracking, Yjs CRDT relay, and notifications.
type Hub struct {
	mu             sync.RWMutex
	projects       map[string]*projectState
	onProjectEmpty func(projectID string)
	upgrader       websocket.Upgrader
}

// NewHub constructs a collaboration WebSocket Hub.
func NewHub(onProjectEmpty func(projectID string)) *Hub {
	return &Hub{
		projects:       map[string]*projectState{},
		onProjectEmpty: onProjectEmpty,
		upgrader: websocket.Upgrader{
			ReadBufferSize:  16 * 1024,
			WriteBufferSize: 16 * 1024,
			CheckOrigin:     checkSameOrigin,
		},
	}
}

func checkSameOrigin(r *http.Request) bool {
	origin := r.Header.Get("Origin")
	if origin == "" {
		return true
	}
	u, err := url.Parse(origin)
	if err != nil {
		return false
	}
	return strings.EqualFold(u.Host, r.Host)
}

func assignColor(userID int64) string {
	idx := int(userID % int64(len(userColors)))
	if idx < 0 {
		idx = -idx
	}
	return userColors[idx]
}

func newClientID() string {
	b := make([]byte, 8)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// ServeWS upgrades an HTTP request to a WebSocket and attaches the client to projectID.
func (h *Hub) ServeWS(w http.ResponseWriter, r *http.Request, projectID string, u *db.User, effectiveRole string) error {
	conn, err := h.upgrader.Upgrade(w, r, nil)
	if err != nil {
		return err
	}
	display := u.DisplayName
	if strings.TrimSpace(display) == "" {
		display = u.Username
	}
	client := &Client{
		hub:       h,
		projectID: projectID,
		conn:      conn,
		send:      make(chan []byte, clientSendCap),
		rooms:     map[string]bool{},
		state: PresenceUser{
			ClientID:    newClientID(),
			UserID:      u.ID,
			Username:    u.Username,
			DisplayName: display,
			Role:        effectiveRole,
			Color:       assignColor(u.ID),
			ActiveTab:   "overview",
		},
	}

	h.register(client)
	go client.writePump()
	go client.readPump()
	return nil
}

func (h *Hub) register(c *Client) {
	h.mu.Lock()
	ps, ok := h.projects[c.projectID]
	if !ok {
		ps = &projectState{
			clients: map[*Client]bool{},
			rooms:   map[string]*yjsRoom{},
		}
		h.projects[c.projectID] = ps
	}
	ps.clients[c] = true
	users := snapshotUsers(ps)
	h.mu.Unlock()

	h.sendMsg(c, WireMessage{
		Type:         "welcome",
		SelfClientID: c.state.ClientID,
		Users:        users,
	})
	h.broadcastExcept(c.projectID, c, WireMessage{
		Type:  "presence",
		Users: users,
	})
}

func (h *Hub) unregister(c *Client) {
	var becomeEmpty bool
	var users []PresenceUser

	h.mu.Lock()
	ps, ok := h.projects[c.projectID]
	if ok {
		delete(ps.clients, c)
		for docKey := range c.rooms {
			if room, rok := ps.rooms[docKey]; rok {
				delete(room.members, c)
				if len(room.members) == 0 {
					delete(ps.rooms, docKey)
				}
			}
		}
		c.rooms = map[string]bool{}
		if len(ps.clients) == 0 {
			delete(h.projects, c.projectID)
			becomeEmpty = true
		} else {
			users = snapshotUsers(ps)
		}
	}
	h.mu.Unlock()

	c.closeOnce.Do(func() {
		close(c.send)
		_ = c.conn.Close()
	})

	if becomeEmpty {
		if h.onProjectEmpty != nil {
			go h.onProjectEmpty(c.projectID)
		}
		return
	}
	if len(users) > 0 {
		h.broadcast(c.projectID, WireMessage{
			Type:  "presence",
			Users: users,
		})
	}
}

func (h *Hub) handleMessage(c *Client, raw []byte) {
	var msg WireMessage
	if err := json.Unmarshal(raw, &msg); err != nil {
		return
	}

	switch msg.Type {
	case "presence_update":
		h.mu.Lock()
		ps, ok := h.projects[c.projectID]
		if !ok {
			h.mu.Unlock()
			return
		}
		if msg.ActiveTab != "" {
			c.state.ActiveTab = msg.ActiveTab
		}
		c.state.ActiveFile = msg.ActiveFile
		if msg.Editing != nil {
			c.state.Editing = *msg.Editing
		}
		if msg.ActiveFile == "" {
			c.state.Cursor = nil
		}
		users := snapshotUsers(ps)
		h.mu.Unlock()
		h.broadcast(c.projectID, WireMessage{
			Type:  "presence",
			Users: users,
		})

	case "cursor":
		h.mu.Lock()
		c.state.Cursor = msg.Cursor
		h.mu.Unlock()
		h.broadcastExcept(c.projectID, c, WireMessage{
			Type:     "cursor",
			ClientID: c.state.ClientID,
			Cursor:   msg.Cursor,
		})

	case "yjs_join":
		docKey := normalizeDocKey(msg.DocKey)
		if docKey == "" {
			return
		}
		h.mu.Lock()
		ps, ok := h.projects[c.projectID]
		if !ok {
			h.mu.Unlock()
			return
		}
		room, rok := ps.rooms[docKey]
		if !rok {
			room = &yjsRoom{
				members: map[*Client]bool{},
				updates: []string{},
			}
			ps.rooms[docKey] = room
		}
		room.members[c] = true
		c.rooms[docKey] = true
		updatesCopy := append([]string(nil), room.updates...)
		isSeeder := len(updatesCopy) == 0 && len(room.members) == 1
		h.mu.Unlock()

		h.sendMsg(c, WireMessage{
			Type:     "yjs_sync",
			DocKey:   docKey,
			Updates:  updatesCopy,
			IsSeeder: isSeeder,
		})

	case "yjs_leave":
		docKey := normalizeDocKey(msg.DocKey)
		if docKey == "" {
			return
		}
		h.mu.Lock()
		ps, ok := h.projects[c.projectID]
		if ok {
			delete(c.rooms, docKey)
			if room, rok := ps.rooms[docKey]; rok {
				delete(room.members, c)
				if len(room.members) == 0 {
					delete(ps.rooms, docKey)
				}
			}
		}
		h.mu.Unlock()

	case "yjs_update":
		// Strict server-side RBAC: viewers may never mutate CRDT rooms.
		if c.state.Role == db.RoleViewer {
			return
		}
		docKey := normalizeDocKey(msg.DocKey)
		if docKey == "" || msg.Update == "" {
			return
		}
		if decoded, err := base64.StdEncoding.DecodeString(msg.Update); err != nil || len(decoded) > maxYjsUpdateBytes {
			return
		}

		h.mu.Lock()
		ps, ok := h.projects[c.projectID]
		if !ok {
			h.mu.Unlock()
			return
		}
		room, rok := ps.rooms[docKey]
		if !rok {
			room = &yjsRoom{
				members: map[*Client]bool{c: true},
				updates: []string{},
			}
			ps.rooms[docKey] = room
			c.rooms[docKey] = true
		}
		if len(room.updates) < maxRoomUpdates {
			room.updates = append(room.updates, msg.Update)
		} else {
			room.updates = append(room.updates[1:], msg.Update)
		}
		targets := make([]*Client, 0, len(room.members))
		for m := range room.members {
			if m != c {
				targets = append(targets, m)
			}
		}
		clientID := c.state.ClientID
		h.mu.Unlock()

		payload, err := json.Marshal(WireMessage{
			Type:     "yjs_update",
			DocKey:   docKey,
			Update:   msg.Update,
			ClientID: clientID,
		})
		if err != nil {
			return
		}
		for _, target := range targets {
			enqueueBytes(target, payload)
		}
	}
}

// NotifyFileSaved clears cached Yjs updates for relFile and notifies clients that disk baseline updated.
func (h *Hub) NotifyFileSaved(projectID, relFile, savedBy string) {
	norm := normalizeDocKey(relFile)
	h.mu.Lock()
	if ps, ok := h.projects[projectID]; ok {
		if room, rok := ps.rooms[norm]; rok {
			room.updates = []string{}
		}
	}
	h.mu.Unlock()

	h.broadcast(projectID, WireMessage{
		Type:       "file_saved",
		ActiveFile: norm,
		SavedBy:    savedBy,
	})
}

// NotifyExternalChange clears cached Yjs updates for externally changed files and prompts browsers to reload.
func (h *Hub) NotifyExternalChange(projectID string, files []string) {
	if len(files) == 0 {
		return
	}
	h.mu.Lock()
	if ps, ok := h.projects[projectID]; ok {
		for _, f := range files {
			if f == "*" {
				for _, room := range ps.rooms {
					room.updates = []string{}
				}
				break
			}
			norm := normalizeDocKey(f)
			if room, rok := ps.rooms[norm]; rok {
				room.updates = []string{}
			}
		}
	}
	h.mu.Unlock()

	h.broadcast(projectID, WireMessage{
		Type:  "external_change",
		Files: files,
	})
}

// NotifyAutoCommit informs connected clients that an auto-commit succeeded.
func (h *Hub) NotifyAutoCommit(projectID, hash, message string) {
	h.broadcast(projectID, WireMessage{
		Type:       "autocommit",
		CommitHash: hash,
		Message:    message,
	})
}

// ClientCount returns the number of active WebSocket clients for projectID.
func (h *Hub) ClientCount(projectID string) int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	if ps, ok := h.projects[projectID]; ok {
		return len(ps.clients)
	}
	return 0
}

// Close terminates all active WebSocket connections cleanly.
func (h *Hub) Close() {
	h.mu.Lock()
	var all []*Client
	for _, ps := range h.projects {
		for c := range ps.clients {
			all = append(all, c)
		}
	}
	h.projects = map[string]*projectState{}
	h.mu.Unlock()

	for _, c := range all {
		c.closeOnce.Do(func() {
			close(c.send)
			_ = c.conn.Close()
		})
	}
}

func (h *Hub) sendMsg(c *Client, msg WireMessage) {
	payload, err := json.Marshal(msg)
	if err != nil {
		return
	}
	enqueueBytes(c, payload)
}

func (h *Hub) broadcast(projectID string, msg WireMessage) {
	h.broadcastExcept(projectID, nil, msg)
}

func (h *Hub) broadcastExcept(projectID string, except *Client, msg WireMessage) {
	payload, err := json.Marshal(msg)
	if err != nil {
		return
	}
	h.mu.RLock()
	ps, ok := h.projects[projectID]
	if !ok {
		h.mu.RUnlock()
		return
	}
	targets := make([]*Client, 0, len(ps.clients))
	for c := range ps.clients {
		if c != except {
			targets = append(targets, c)
		}
	}
	h.mu.RUnlock()

	for _, target := range targets {
		enqueueBytes(target, payload)
	}
}

func enqueueBytes(c *Client, payload []byte) {
	defer func() {
		// Guard against racing with close(c.send) during unregister.
		_ = recover()
	}()
	select {
	case c.send <- payload:
	default:
		// Drop slow client's frame rather than blocking the hub.
	}
}

func snapshotUsers(ps *projectState) []PresenceUser {
	users := make([]PresenceUser, 0, len(ps.clients))
	for c := range ps.clients {
		u := c.state
		if c.state.Cursor != nil {
			cp := *c.state.Cursor
			u.Cursor = &cp
		}
		users = append(users, u)
	}
	sort.Slice(users, func(i, j int) bool {
		if users[i].Username != users[j].Username {
			return strings.ToLower(users[i].Username) < strings.ToLower(users[j].Username)
		}
		return users[i].ClientID < users[j].ClientID
	})
	return users
}

func normalizeDocKey(key string) string {
	k := strings.TrimSpace(strings.ReplaceAll(key, `\`, "/"))
	k = strings.TrimPrefix(k, "/")
	if k == "" || strings.Contains(k, "..") || strings.ContainsRune(k, 0) {
		return ""
	}
	return k
}

func (c *Client) readPump() {
	defer c.hub.unregister(c)
	c.conn.SetReadLimit(maxMessageBytes)
	_ = c.conn.SetReadDeadline(time.Now().Add(pongWait))
	c.conn.SetPongHandler(func(string) error {
		return c.conn.SetReadDeadline(time.Now().Add(pongWait))
	})

	for {
		_, message, err := c.conn.ReadMessage()
		if err != nil {
			break
		}
		c.hub.handleMessage(c, message)
	}
}

func (c *Client) writePump() {
	ticker := time.NewTicker(pingPeriod)
	defer func() {
		ticker.Stop()
		_ = c.conn.Close()
	}()

	for {
		select {
		case payload, ok := <-c.send:
			_ = c.conn.SetWriteDeadline(time.Now().Add(writeWait))
			if !ok {
				_ = c.conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}
			if err := c.conn.WriteMessage(websocket.TextMessage, payload); err != nil {
				return
			}
		case <-ticker.C:
			_ = c.conn.SetWriteDeadline(time.Now().Add(writeWait))
			if err := c.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}
