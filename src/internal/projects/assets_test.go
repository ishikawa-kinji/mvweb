package projects

import (
	"bytes"
	"errors"
	"image"
	"image/color"
	"image/png"
	"os"
	"path/filepath"
	"testing"
)

func makeTestPNG(t *testing.T, w, h int) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	img.Set(0, 0, color.RGBA{R: 255, A: 255})
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatalf("png.Encode: %v", err)
	}
	return buf.Bytes()
}

func TestAssetListingAndResolution(t *testing.T) {
	root := t.TempDir()
	proj := filepath.Join(root, "Game1")
	_ = os.MkdirAll(filepath.Join(proj, "data"), 0o755)
	_ = os.MkdirAll(filepath.Join(proj, "img", "faces"), 0o755)
	_ = os.MkdirAll(filepath.Join(proj, "audio", "bgm"), 0o755)
	_ = os.WriteFile(filepath.Join(proj, "Game.rpgproject"), []byte("RPGMV 1.6.3"), 0o644)
	_ = os.WriteFile(filepath.Join(proj, "data", "System.json"), []byte(`{"gameTitle":"G"}`), 0o644)

	_ = os.WriteFile(filepath.Join(proj, "img", "faces", "Actor2.png"), makeTestPNG(t, 32, 16), 0o644)
	_ = os.WriteFile(filepath.Join(proj, "img", "faces", "Actor1.png"), makeTestPNG(t, 8, 4), 0o644)
	_ = os.WriteFile(filepath.Join(proj, "img", "faces", "ignore.txt"), []byte("txt"), 0o644)

	_ = os.WriteFile(filepath.Join(proj, "audio", "bgm", "Battle1.ogg"), []byte("OggS12345"), 0o644)
	_ = os.WriteFile(filepath.Join(proj, "audio", "bgm", "Battle1.m4a"), []byte("\x00\x00\x00\x18ftypM4A "), 0o644)
	_ = os.WriteFile(filepath.Join(proj, "audio", "bgm", "Town1.ogg"), []byte("OggS9"), 0o644)

	mgr := NewManager(root, "")

	imgs, err := mgr.ListImageAssets("Game1", "faces")
	if err != nil {
		t.Fatalf("ListImageAssets: %v", err)
	}
	if len(imgs) != 2 || imgs[0].Name != "Actor1" || imgs[1].Name != "Actor2" {
		t.Fatalf("unexpected images: %+v", imgs)
	}
	if imgs[0].Width != 8 || imgs[0].Height != 4 {
		t.Fatalf("expected Actor1 8x4, got %dx%d", imgs[0].Width, imgs[0].Height)
	}
	if imgs[1].Width != 32 || imgs[1].Height != 16 {
		t.Fatalf("expected Actor2 32x16, got %dx%d", imgs[1].Width, imgs[1].Height)
	}

	// Missing allowed category folder returns empty list, not error
	pics, err := mgr.ListImageAssets("Game1", "pictures")
	if err != nil || len(pics) != 0 {
		t.Fatalf("expected empty pictures slice, got %+v (%v)", pics, err)
	}

	// Invalid category rejected
	if _, err := mgr.ListImageAssets("Game1", "../data"); !errors.Is(err, ErrInvalidCategory) {
		t.Fatalf("expected ErrInvalidCategory, got %v", err)
	}

	// Valid resolution
	p, err := mgr.ResolveImageAsset("Game1", "faces", "Actor1.png")
	if err != nil || filepath.Base(p) != "Actor1.png" {
		t.Fatalf("expected Actor1.png, got %q (%v)", p, err)
	}

	// Path traversal and invalid extension rejected
	if _, err := mgr.ResolveImageAsset("Game1", "faces", "../../Game.rpgproject"); !errors.Is(err, ErrPathTraversal) {
		t.Fatalf("expected ErrPathTraversal, got %v", err)
	}
	if _, err := mgr.ResolveImageAsset("Game1", "faces", "ignore.txt"); !errors.Is(err, ErrPathTraversal) {
		t.Fatalf("expected ErrPathTraversal for .txt, got %v", err)
	}

	// Audio grouping and sizes
	audio, err := mgr.ListAudioAssets("Game1", "bgm")
	if err != nil {
		t.Fatalf("ListAudioAssets: %v", err)
	}
	if len(audio) != 2 || audio[0].Name != "Battle1" || len(audio[0].Formats) != 2 {
		t.Fatalf("unexpected audio list: %+v", audio)
	}
	if audio[0].Formats[0] != "m4a" || audio[0].Formats[1] != "ogg" {
		t.Fatalf("expected sorted [m4a ogg], got %+v", audio[0].Formats)
	}
	if audio[0].Sizes["ogg"] != 9 || audio[0].Sizes["m4a"] != 12 {
		t.Fatalf("unexpected Battle1 sizes: %+v", audio[0].Sizes)
	}
	if audio[1].Name != "Town1" || len(audio[1].Formats) != 1 || audio[1].Formats[0] != "ogg" {
		t.Fatalf("unexpected Town1 formats: %+v", audio[1])
	}

	// Audio resolution
	ap, err := mgr.ResolveAudioAsset("Game1", "bgm", "Battle1.ogg")
	if err != nil || filepath.Base(ap) != "Battle1.ogg" {
		t.Fatalf("expected Battle1.ogg, got %q (%v)", ap, err)
	}
	if _, err := mgr.ResolveAudioAsset("Game1", "invalid", "Battle1.ogg"); !errors.Is(err, ErrInvalidCategory) {
		t.Fatalf("expected ErrInvalidCategory, got %v", err)
	}
}

func TestAssetUploadDeleteAndValidation(t *testing.T) {
	root := t.TempDir()
	proj := filepath.Join(root, "Game1")
	_ = os.MkdirAll(filepath.Join(proj, "data"), 0o755)
	_ = os.WriteFile(filepath.Join(proj, "Game.rpgproject"), []byte("RPGMV 1.6.3"), 0o644)
	_ = os.WriteFile(filepath.Join(proj, "data", "System.json"), []byte(`{"gameTitle":"G"}`), 0o644)

	mgr := NewManager(root, "")

	// Valid PNG upload (creates missing img/characters dir) and MV special prefix chars
	pngBytes := makeTestPNG(t, 12, 24)
	info, err := mgr.SaveImageAsset("Game1", "characters", "!Chest.png", pngBytes)
	if err != nil {
		t.Fatalf("SaveImageAsset: %v", err)
	}
	if info.Name != "!Chest" || info.Width != 12 || info.Height != 24 || info.Size != int64(len(pngBytes)) {
		t.Fatalf("unexpected image info: %+v", info)
	}

	// Invalid PNG bytes rejected
	if _, err := mgr.SaveImageAsset("Game1", "characters", "fake.png", []byte("not a png")); !errors.Is(err, ErrInvalidAssetType) {
		t.Fatalf("expected ErrInvalidAssetType, got %v", err)
	}
	// Traversal / hidden / illegal filenames rejected
	for _, bad := range []string{"../evil.png", ".hidden.png", "bad.jpg", "a:b.png"} {
		if _, err := mgr.SaveImageAsset("Game1", "characters", bad, pngBytes); !errors.Is(err, ErrInvalidFilename) {
			t.Fatalf("expected ErrInvalidFilename for %q, got %v", bad, err)
		}
	}

	// Delete PNG
	if err := mgr.DeleteImageAsset("Game1", "characters", "!Chest.png"); err != nil {
		t.Fatalf("DeleteImageAsset: %v", err)
	}
	if err := mgr.DeleteImageAsset("Game1", "characters", "!Chest.png"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("expected ErrNotFound after delete, got %v", err)
	}

	// Valid OGG + M4A uploads
	oggBytes := []byte("OggS\x00\x02dummy-ogg")
	aInfo, err := mgr.SaveAudioAsset("Game1", "bgm", "Theme1.ogg", oggBytes)
	if err != nil {
		t.Fatalf("SaveAudioAsset ogg: %v", err)
	}
	if len(aInfo.Formats) != 1 || aInfo.Formats[0] != "ogg" {
		t.Fatalf("expected [ogg], got %+v", aInfo)
	}
	m4aBytes := []byte("\x00\x00\x00\x18ftypM4A dummy-m4a")
	aInfo, err = mgr.SaveAudioAsset("Game1", "bgm", "Theme1.m4a", m4aBytes)
	if err != nil {
		t.Fatalf("SaveAudioAsset m4a: %v", err)
	}
	if len(aInfo.Formats) != 2 || aInfo.Sizes["m4a"] != int64(len(m4aBytes)) || aInfo.Sizes["ogg"] != int64(len(oggBytes)) {
		t.Fatalf("expected both formats & sizes, got %+v", aInfo)
	}

	// Invalid audio magic rejected
	if _, err := mgr.SaveAudioAsset("Game1", "bgm", "Bad.ogg", []byte("RIFFxxxx")); !errors.Is(err, ErrInvalidAssetType) {
		t.Fatalf("expected ErrInvalidAssetType for bad ogg, got %v", err)
	}
	if _, err := mgr.SaveAudioAsset("Game1", "bgm", "Bad.m4a", []byte("OggSxxxx")); !errors.Is(err, ErrInvalidAssetType) {
		t.Fatalf("expected ErrInvalidAssetType for bad m4a, got %v", err)
	}

	// Delete audio file
	if err := mgr.DeleteAudioAsset("Game1", "bgm", "Theme1.ogg"); err != nil {
		t.Fatalf("DeleteAudioAsset: %v", err)
	}
}

func TestFindAssetReferences(t *testing.T) {
	root := t.TempDir()
	proj := filepath.Join(root, "Game1")
	_ = os.MkdirAll(filepath.Join(proj, "data"), 0o755)
	_ = os.WriteFile(filepath.Join(proj, "Game.rpgproject"), []byte("RPGMV 1.6.3"), 0o644)
	_ = os.WriteFile(filepath.Join(proj, "data", "System.json"), []byte(`{"gameTitle":"G","titleBgm":{"name":"Theme1"}}`), 0o644)
	_ = os.WriteFile(filepath.Join(proj, "data", "Actors.json"), []byte(`[null,{"faceName":"Actor1","characterName":"Actor1"},{"faceName":"Actor10"}]`), 0o644)
	_ = os.WriteFile(filepath.Join(proj, "data", "Map001.json"), []byte(`{"events":[null,{"pages":[{"list":[{"code":101,"parameters":["Actor1",0,0,2]}]}]}]}`), 0o644)

	mgr := NewManager(root, "")
	refs, err := mgr.FindAssetReferences("Game1", "Actor1.png")
	if err != nil {
		t.Fatalf("FindAssetReferences: %v", err)
	}
	if len(refs) != 2 {
		t.Fatalf("expected 2 referencing files (no false positive on Actor10), got %+v", refs)
	}
	if refs[0].File != "Actors.json" || refs[0].Count != 2 {
		t.Fatalf("expected Actors.json count 2, got %+v", refs[0])
	}
	if refs[1].File != "Map001.json" || refs[1].Count != 1 {
		t.Fatalf("expected Map001.json count 1, got %+v", refs[1])
	}

	none, err := mgr.FindAssetReferences("Game1", "UnusedAsset")
	if err != nil || len(none) != 0 {
		t.Fatalf("expected no refs, got %+v (%v)", none, err)
	}

	// Read-only check against real Project1 if available
	realDir := filepath.Join("..", "..", "..", "projects")
	if isRegularFile(filepath.Join(realDir, "Project1", "data", "Actors.json")) {
		realMgr := NewManager(realDir, "")
		realRefs, err := realMgr.FindAssetReferences("Project1", "Actor1")
		if err != nil {
			t.Fatalf("real FindAssetReferences: %v", err)
		}
		if len(realRefs) == 0 {
			t.Fatalf("expected real Project1 references for Actor1")
		}
	}
}
