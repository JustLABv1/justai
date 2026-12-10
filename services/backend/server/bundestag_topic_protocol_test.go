package server

import "testing"

func TestProtocolTopicKey(t *testing.T) {
	protocol := plenaryProtocol{
		Items: []protocolItem{
			{Key: "top-1a", Kind: "TOP", Numbers: []int{1}, Label: "TOP 1a", Title: "Haushalt"},
			{Key: "top-1b", Kind: "TOP", Numbers: []int{1}, Label: "TOP 1b", Title: "Bildung"},
			{Key: "zp-1", Kind: "ZP", Numbers: []int{1}, Label: "ZP 1", Title: "Forschung"},
			{Key: "top-2", Kind: "TOP", Numbers: []int{2}, Label: "TOP 2", Title: "Ohne Redebeiträge"},
		},
		Lines: []protocolLine{{Item: 0}, {Item: 1}, {Item: 2}},
	}
	for _, tc := range []struct {
		name  string
		topic protocolItem
		want  string
	}{
		{"prefer matching title", protocolItem{Kind: "TOP", Numbers: []int{1}, Title: " BILDUNG "}, "top-1b"},
		{"respect TOP and ZP", protocolItem{Kind: "ZP", Numbers: []int{1}}, "zp-1"},
		{"prefer matching label", protocolItem{Kind: "TOP", Numbers: []int{1}, Label: "TOP 1a"}, "top-1a"},
		{"reject ambiguous numbers", protocolItem{Kind: "TOP", Numbers: []int{1}}, ""},
		{"require transcript lines", protocolItem{Kind: "TOP", Numbers: []int{2}}, ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := protocolTopicKey(protocol, tc.topic); got != tc.want {
				t.Fatalf("got %q, want %q", got, tc.want)
			}
		})
	}
}
