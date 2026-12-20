package mvjson

import (
	"bytes"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestRoundTripRealProject1Data(t *testing.T) {
	dataDir := filepath.Join("..", "..", "..", "projects", "Project1", "data")
	if _, err := os.Stat(dataDir); err != nil {
		t.Skipf("real Project1 data not available: %v", err)
	}
	files := []string{
		"Actors.json",
		"Classes.json",
		"CommonEvents.json",
		"Items.json",
		"Map001.json",
		"Map003.json",
		"Map004.json",
		"MapInfos.json",
		"System.json",
		"Tilesets.json",
	}

	for _, name := range files {
		t.Run(name, func(t *testing.T) {
			orig, err := os.ReadFile(filepath.Join(dataDir, name))
			if err != nil {
				t.Fatalf("read %s: %v", name, err)
			}
			got, err := Normalize(name, orig)
			if err != nil {
				t.Fatalf("Normalize(%s): %v", name, err)
			}
			if !bytes.Equal(got, orig) {
				minLen := len(got)
				if len(orig) < minLen {
					minLen = len(orig)
				}
				diffAt := -1
				for i := 0; i < minLen; i++ {
					if got[i] != orig[i] {
						diffAt = i
						break
					}
				}
				t.Fatalf("%s round-trip mismatch: orig len=%d, got len=%d, first diff=%d\norig snippet: %q\ngot  snippet: %q",
					name, len(orig), len(got), diffAt, snippet(orig, diffAt), snippet(got, diffAt))
			}
		})
	}

	// Map002.json in Project1 is 4-space pretty-printed externally; verify normalizing it produces stable idempotent MV output.
	t.Run("Map002_idempotent", func(t *testing.T) {
		orig, err := os.ReadFile(filepath.Join(dataDir, "Map002.json"))
		if err != nil {
			t.Fatalf("read Map002.json: %v", err)
		}
		once, err := Normalize("Map002.json", orig)
		if err != nil {
			t.Fatalf("Normalize(Map002.json): %v", err)
		}
		twice, err := Normalize("Map002.json", once)
		if err != nil {
			t.Fatalf("second Normalize(Map002.json): %v", err)
		}
		if !bytes.Equal(once, twice) {
			t.Fatalf("Map002.json normalization is not idempotent")
		}
	})
}

func TestNotetagNoHTMLEscaping(t *testing.T) {
	in := `[{"id":1,"note":"<Tag:1 & 2>"}]`
	// Needs null at index 0 for Actors.json
	in = `[null,{"id":1,"note":"<Tag:1 & 2>"}]`
	out, err := Normalize("Actors.json", []byte(in))
	if err != nil {
		t.Fatalf("Normalize: %v", err)
	}
	s := string(out)
	if !strings.Contains(s, `<Tag:1 & 2>`) {
		t.Fatalf("expected unescaped notetag, got %s", s)
	}
	if strings.Contains(s, `\u003c`) || strings.Contains(s, `\u003e`) || strings.Contains(s, `\u0026`) {
		t.Fatalf("HTML escaping found in output: %s", s)
	}
}

func TestValidationErrors(t *testing.T) {
	cases := []struct {
		name string
		raw  string
	}{
		{"Actors.json", `[{"id":1}]`},
		{"Actors.json", `{}`},
		{"System.json", `[null]`},
		{"Map001.json", `{"width":10,"data":[],"events":[{"id":1}]}`},
		{"Map001.json", `{"width":10,"events":[null]}`},
		{"Actors.json", `{invalid`},
	}
	for _, tc := range cases {
		if _, err := Normalize(tc.name, []byte(tc.raw)); err == nil {
			t.Errorf("expected error for %s with %s", tc.name, tc.raw)
		}
	}
}

func snippet(b []byte, pos int) string {
	if pos < 0 {
		if len(b) > 80 {
			return string(b[len(b)-80:])
		}
		return string(b)
	}
	start := pos - 30
	if start < 0 {
		start = 0
	}
	end := pos + 50
	if end > len(b) {
		end = len(b)
	}
	return string(b[start:end])
}
