package server

import (
	"database/sql/driver"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"

	"github.com/gin-gonic/gin"
	"justai-backend/middleware"
)

const (
	maintenanceErrorCode       = "maintenance_mode"
	maintenanceDefaultMessage  = "JustAI is undergoing maintenance. Please check back soon."
	maxMaintenanceLinks        = 6
	maxMaintenanceLinkLabelLen = 80
	maxMaintenanceTitleLen     = 120
	maxMaintenanceMessageLen   = 4000
)

// maintenanceLink is one button on the maintenance page, such as a status page
// or a support contact.
type maintenanceLink struct {
	Label string `json:"label"`
	URL   string `json:"url"`
}

// maintenanceLinks is stored as JSONB.
type maintenanceLinks []maintenanceLink

func (links *maintenanceLinks) Scan(value any) error {
	var raw []byte
	switch typed := value.(type) {
	case nil:
		*links = maintenanceLinks{}
		return nil
	case []byte:
		raw = typed
	case string:
		raw = []byte(typed)
	default:
		return fmt.Errorf("unsupported maintenance links type %T", value)
	}
	var decoded maintenanceLinks
	if err := json.Unmarshal(raw, &decoded); err != nil {
		return err
	}
	if decoded == nil {
		decoded = maintenanceLinks{}
	}
	*links = decoded
	return nil
}

func (links maintenanceLinks) Value() (driver.Value, error) {
	if links == nil {
		links = maintenanceLinks{}
	}
	encoded, err := json.Marshal(links)
	return string(encoded), err
}

// normalizeMaintenanceLinks drops empty rows and rejects links a browser should
// not follow from a public page.
func normalizeMaintenanceLinks(input []maintenanceLink) (maintenanceLinks, error) {
	result := maintenanceLinks{}
	for _, link := range input {
		label := strings.TrimSpace(link.Label)
		target := strings.TrimSpace(link.URL)
		if label == "" && target == "" {
			continue
		}
		if target == "" {
			return nil, fmt.Errorf("maintenance link %q needs a URL", label)
		}
		parsed, err := url.Parse(target)
		if err != nil {
			return nil, fmt.Errorf("maintenance link %q is not a valid URL", target)
		}
		switch strings.ToLower(parsed.Scheme) {
		case "http", "https":
			if parsed.Host == "" {
				return nil, fmt.Errorf("maintenance link %q is not a valid URL", target)
			}
		case "mailto", "tel":
			if parsed.Opaque == "" {
				return nil, fmt.Errorf("maintenance link %q is not a valid URL", target)
			}
		default:
			return nil, fmt.Errorf("maintenance links must use http, https, mailto or tel")
		}
		if label == "" {
			label = target
		}
		if len([]rune(label)) > maxMaintenanceLinkLabelLen {
			return nil, fmt.Errorf("maintenance link labels can be at most %d characters", maxMaintenanceLinkLabelLen)
		}
		result = append(result, maintenanceLink{Label: label, URL: target})
	}
	if len(result) > maxMaintenanceLinks {
		return nil, fmt.Errorf("at most %d maintenance links are allowed", maxMaintenanceLinks)
	}
	return result, nil
}

// publicMaintenance is what the unauthenticated auth config exposes.
func publicMaintenance(settings platformSettings) gin.H {
	links := settings.MaintenanceLinks
	if links == nil {
		links = maintenanceLinks{}
	}
	return gin.H{
		"enabled": settings.MaintenanceEnabled,
		"title":   settings.MaintenanceTitle,
		"message": settings.MaintenanceMessage,
		"links":   links,
	}
}

func maintenanceMessage(settings platformSettings) string {
	if message := strings.TrimSpace(settings.MaintenanceMessage); message != "" {
		return message
	}
	return maintenanceDefaultMessage
}

func abortMaintenance(c *gin.Context, settings platformSettings) {
	middleware.AbortError(c, http.StatusServiceUnavailable, maintenanceErrorCode, maintenanceMessage(settings))
}

// maintenanceAllowedPaths stay reachable for everyone while maintenance mode is
// on, so the interface can tell who is signed in and let them sign out.
var maintenanceAllowedPaths = map[string]bool{
	"/api/v1/auth/me":     true,
	"/api/v1/auth/logout": true,
}

// maintenanceGate blocks every authenticated request from anyone but a
// platform administrator while maintenance mode is on. It must run after
// RequireAuth. An unreadable settings row lets the request through: the
// feature gates already fail closed, and a broken control plane must not lock
// administrators out of the API they need to repair it.
func (a *App) maintenanceGate() gin.HandlerFunc {
	return func(c *gin.Context) {
		if a.DB == nil || maintenanceAllowedPaths[c.FullPath()] {
			c.Next()
			return
		}
		if principal, ok := middleware.GetPrincipal(c); ok && principal.PlatformAdmin {
			c.Next()
			return
		}
		settings, err := a.readPlatformSettings(c)
		if err == nil && settings.MaintenanceEnabled {
			abortMaintenance(c, settings)
			return
		}
		c.Next()
	}
}
