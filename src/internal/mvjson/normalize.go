package mvjson

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"path/filepath"
	"regexp"
	"strings"
)

var mapFilePattern = regexp.MustCompile(`^Map\d{3}\.json$`)

var dbArrayFiles = map[string]bool{
	"Actors.json":       true,
	"Classes.json":      true,
	"Skills.json":       true,
	"Items.json":        true,
	"Weapons.json":      true,
	"Armors.json":       true,
	"Enemies.json":      true,
	"Troops.json":       true,
	"States.json":       true,
	"Animations.json":   true,
	"Tilesets.json":     true,
	"CommonEvents.json": true,
	"MapInfos.json":     true,
}

// KV is an ordered key-value pair inside an OrderedObject.
type KV struct {
	Key   string
	Value any
}

// OrderedObject preserves JSON object key order across parse and serialize.
type OrderedObject struct {
	Entries []KV
}

// Normalize parses raw JSON and formats it deterministically using RPG Maker MV rules:
// - No HTML escaping (<, >, & preserved for MV notetags)
// - No trailing newline
// - Exact key order preserved
// - System.json: single compact line
// - MapXXX.json: header line, "data":[...], "events":[...] one entry per line
// - Database arrays: "[" then one compact entry per line, then "]" (index 0 must be null)
func Normalize(filename string, raw []byte) ([]byte, error) {
	val, err := ParseOrdered(raw)
	if err != nil {
		return nil, fmt.Errorf("invalid JSON in %s: %w", filepath.Base(filename), err)
	}

	base := filepath.Base(filename)
	switch {
	case base == "System.json":
		return normalizeSystem(val)
	case mapFilePattern.MatchString(base):
		return normalizeMap(base, val)
	case dbArrayFiles[base]:
		return normalizeArray(base, val)
	default:
		var buf bytes.Buffer
		if err := writeCompact(&buf, val); err != nil {
			return nil, err
		}
		return buf.Bytes(), nil
	}
}

func normalizeSystem(val any) ([]byte, error) {
	if _, ok := val.(*OrderedObject); !ok {
		return nil, errors.New("System.json root must be a JSON object")
	}
	var buf bytes.Buffer
	if err := writeCompact(&buf, val); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func normalizeArray(name string, val any) ([]byte, error) {
	arr, ok := val.([]any)
	if !ok {
		return nil, fmt.Errorf("%s root must be a JSON array", name)
	}
	if len(arr) == 0 || arr[0] != nil {
		return nil, fmt.Errorf("%s must contain null at index 0", name)
	}
	var buf bytes.Buffer
	buf.WriteString("[\n")
	for i, elem := range arr {
		if err := writeCompact(&buf, elem); err != nil {
			return nil, err
		}
		if i < len(arr)-1 {
			buf.WriteByte(',')
		}
		buf.WriteByte('\n')
	}
	buf.WriteByte(']')
	return buf.Bytes(), nil
}

func normalizeMap(name string, val any) ([]byte, error) {
	obj, ok := val.(*OrderedObject)
	if !ok {
		return nil, fmt.Errorf("%s root must be a JSON object", name)
	}

	var dataVal any
	var hasData bool
	var eventsVal any
	var hasEvents bool
	headers := make([]KV, 0, len(obj.Entries))

	for _, kv := range obj.Entries {
		switch kv.Key {
		case "data":
			dataVal = kv.Value
			hasData = true
		case "events":
			eventsVal = kv.Value
			hasEvents = true
		default:
			headers = append(headers, kv)
		}
	}

	if !hasData {
		return nil, fmt.Errorf("%s missing required \"data\" array", name)
	}
	if _, ok := dataVal.([]any); !ok {
		return nil, fmt.Errorf("%s \"data\" must be an array", name)
	}
	if !hasEvents {
		return nil, fmt.Errorf("%s missing required \"events\" array", name)
	}
	eventsArr, ok := eventsVal.([]any)
	if !ok {
		return nil, fmt.Errorf("%s \"events\" must be an array", name)
	}
	if len(eventsArr) > 0 && eventsArr[0] != nil {
		return nil, fmt.Errorf("%s \"events\" must contain null at index 0", name)
	}

	var buf bytes.Buffer
	buf.WriteString("{\n")
	for i, kv := range headers {
		writeJSONString(&buf, kv.Key)
		buf.WriteByte(':')
		if err := writeCompact(&buf, kv.Value); err != nil {
			return nil, err
		}
		buf.WriteByte(',')
		if i == len(headers)-1 {
			buf.WriteByte('\n')
		}
	}

	buf.WriteString(`"data":`)
	if err := writeCompact(&buf, dataVal); err != nil {
		return nil, err
	}
	buf.WriteString(",\n")

	buf.WriteString(`"events":`)
	buf.WriteString("[\n")
	for i, ev := range eventsArr {
		if err := writeCompact(&buf, ev); err != nil {
			return nil, err
		}
		if i < len(eventsArr)-1 {
			buf.WriteByte(',')
		}
		buf.WriteByte('\n')
	}
	buf.WriteString("]\n}")
	return buf.Bytes(), nil
}

// ParseOrdered decodes raw JSON while preserving object key order and exact number representations.
func ParseOrdered(raw []byte) (any, error) {
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()

	val, err := decodeValue(dec)
	if err != nil {
		return nil, err
	}
	// Ensure no trailing garbage after the root JSON value.
	if tok, err := dec.Token(); err != io.EOF {
		if err != nil {
			return nil, err
		}
		return nil, fmt.Errorf("unexpected trailing token %v", tok)
	}
	return val, nil
}

func decodeValue(dec *json.Decoder) (any, error) {
	tok, err := dec.Token()
	if err != nil {
		return nil, err
	}
	return decodeFromToken(dec, tok)
}

func decodeFromToken(dec *json.Decoder, tok json.Token) (any, error) {
	switch t := tok.(type) {
	case json.Delim:
		switch t {
		case '{':
			obj := &OrderedObject{}
			for dec.More() {
				keyTok, err := dec.Token()
				if err != nil {
					return nil, err
				}
				key, ok := keyTok.(string)
				if !ok {
					return nil, fmt.Errorf("expected object key string, got %T", keyTok)
				}
				val, err := decodeValue(dec)
				if err != nil {
					return nil, err
				}
				obj.Entries = append(obj.Entries, KV{Key: key, Value: val})
			}
			endTok, err := dec.Token()
			if err != nil {
				return nil, err
			}
			if d, ok := endTok.(json.Delim); !ok || d != '}' {
				return nil, fmt.Errorf("expected '}', got %v", endTok)
			}
			return obj, nil
		case '[':
			arr := []any{}
			for dec.More() {
				val, err := decodeValue(dec)
				if err != nil {
					return nil, err
				}
				arr = append(arr, val)
			}
			endTok, err := dec.Token()
			if err != nil {
				return nil, err
			}
			if d, ok := endTok.(json.Delim); !ok || d != ']' {
				return nil, fmt.Errorf("expected ']', got %v", endTok)
			}
			return arr, nil
		default:
			return nil, fmt.Errorf("unexpected delimiter %q", t)
		}
	case string, bool, json.Number, nil:
		return t, nil
	default:
		return nil, fmt.Errorf("unexpected token type %T", tok)
	}
}

func writeCompact(buf *bytes.Buffer, v any) error {
	switch val := v.(type) {
	case nil:
		buf.WriteString("null")
	case bool:
		if val {
			buf.WriteString("true")
		} else {
			buf.WriteString("false")
		}
	case json.Number:
		buf.WriteString(val.String())
	case string:
		writeJSONString(buf, val)
	case []any:
		buf.WriteByte('[')
		for i, elem := range val {
			if i > 0 {
				buf.WriteByte(',')
			}
			if err := writeCompact(buf, elem); err != nil {
				return err
			}
		}
		buf.WriteByte(']')
	case *OrderedObject:
		buf.WriteByte('{')
		for i, kv := range val.Entries {
			if i > 0 {
				buf.WriteByte(',')
			}
			writeJSONString(buf, kv.Key)
			buf.WriteByte(':')
			if err := writeCompact(buf, kv.Value); err != nil {
				return err
			}
		}
		buf.WriteByte('}')
	default:
		return fmt.Errorf("unsupported JSON value type %T", v)
	}
	return nil
}

// writeJSONString encodes s as a JSON string literal with HTML characters (<, >, &) unescaped.
func writeJSONString(buf *bytes.Buffer, s string) {
	var tmp bytes.Buffer
	enc := json.NewEncoder(&tmp)
	enc.SetEscapeHTML(false)
	_ = enc.Encode(s)
	// json.Encoder.Encode appends a single '\n'; trim it.
	b := tmp.Bytes()
	if len(b) > 0 && b[len(b)-1] == '\n' {
		b = b[:len(b)-1]
	}
	buf.Write(b)
}

// IsValidDataFilename returns true if name is a safe direct JSON filename under data/.
func IsValidDataFilename(name string) bool {
	if name == "" || !strings.HasSuffix(name, ".json") {
		return false
	}
	if strings.ContainsAny(name, `/\`) || name == "." || name == ".." {
		return false
	}
	if filepath.Base(name) != name {
		return false
	}
	return true
}
