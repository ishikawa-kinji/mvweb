package webui

import (
	"embed"
	"io/fs"
)

//go:embed all:dist
var distFiles embed.FS

// FS returns the embedded frontend build directory (dist/).
func FS() (fs.FS, error) {
	return fs.Sub(distFiles, "dist")
}
