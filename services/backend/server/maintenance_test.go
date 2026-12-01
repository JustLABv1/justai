package server

import "testing"

func TestNormalizeMaintenanceLinks(t *testing.T) {
	links, err := normalizeMaintenanceLinks([]maintenanceLink{
		{Label: " Status ", URL: " https://status.example.com "},
		{Label: "", URL: ""},
		{Label: "", URL: "mailto:support@example.com"},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(links) != 2 {
		t.Fatalf("expected 2 links, got %d", len(links))
	}
	if links[0] != (maintenanceLink{Label: "Status", URL: "https://status.example.com"}) {
		t.Fatalf("unexpected first link: %+v", links[0])
	}
	if links[1].Label != "mailto:support@example.com" {
		t.Fatalf("an unlabeled link should fall back to its URL, got %q", links[1].Label)
	}

	for _, bad := range []maintenanceLink{
		{Label: "Script", URL: "javascript:alert(1)"},
		{Label: "Relative", URL: "/status"},
		{Label: "No URL"},
		{Label: "Data", URL: "data:text/html,hi"},
	} {
		if _, err := normalizeMaintenanceLinks([]maintenanceLink{bad}); err == nil {
			t.Fatalf("expected %+v to be rejected", bad)
		}
	}

	many := make([]maintenanceLink, maxMaintenanceLinks+1)
	for index := range many {
		many[index] = maintenanceLink{Label: "x", URL: "https://example.com"}
	}
	if _, err := normalizeMaintenanceLinks(many); err == nil {
		t.Fatal("expected too many links to be rejected")
	}
}

func TestMaintenanceLinksScan(t *testing.T) {
	var links maintenanceLinks
	if err := links.Scan([]byte(`[{"label":"Status","url":"https://status.example.com"}]`)); err != nil {
		t.Fatal(err)
	}
	if len(links) != 1 || links[0].Label != "Status" {
		t.Fatalf("unexpected links: %+v", links)
	}
	if err := links.Scan(nil); err != nil || links == nil || len(links) != 0 {
		t.Fatalf("nil should scan to an empty list, got %+v (%v)", links, err)
	}
	value, err := maintenanceLinks(nil).Value()
	if err != nil || value != "[]" {
		t.Fatalf("nil links should encode as [], got %v (%v)", value, err)
	}
}
