package gitprovider

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
)

// Relations between issues: parent and sub-issues and "blocked by" on
// GitHub; "relates to", "blocks" and "is blocked by" links on GitLab.

// Relation is one issue linked to another.
type Relation struct {
	// Type is how the linked issue relates to the one being read: parent,
	// sub_issue, blocks, blocked_by or relates_to.
	Type       string `json:"type"`
	Repository string `json:"repository"`
	Number     int    `json:"number"`
	Title      string `json:"title,omitempty"`
	State      string `json:"state,omitempty"`
	URL        string `json:"url,omitempty"`
}

const maxRelations = 50

// RelationTypes are the relations LinkIssues understands.
var RelationTypes = []string{"parent", "sub_issue", "blocks", "blocked_by", "relates_to"}

func githubRelation(kind, fallbackRepository string, issue githubIssue) Relation {
	summary := issue.summary(fallbackRepository)
	return Relation{Type: kind, Repository: summary.Repository, Number: summary.Number, Title: summary.Title, State: summary.State, URL: summary.URL}
}

// githubIssueRelations reads parent, sub-issues and dependencies. They are
// extras: hosts or plans without these APIs simply show none.
func (c *Client) githubIssueRelations(ctx context.Context, repository string, issue githubIssue) []Relation {
	if issue.PullRequest != nil {
		return nil
	}
	base := append(c.repoSegments(repository), "issues", strconv.Itoa(issue.Number))
	var relations []Relation
	var parent githubIssue
	if _, err := c.get(ctx, append(append([]string{}, base...), "parent"), nil, "", &parent); err == nil && parent.Number > 0 {
		relations = append(relations, githubRelation("parent", repository, parent))
	}
	lists := []struct {
		kind    string
		path    []string
		present bool
	}{
		{"sub_issue", []string{"sub_issues"}, issue.SubIssuesSummary != nil && issue.SubIssuesSummary.Total > 0},
		{"blocked_by", []string{"dependencies", "blocked_by"}, issue.DependenciesSummary != nil && issue.DependenciesSummary.BlockedBy > 0},
		{"blocks", []string{"dependencies", "blocking"}, issue.DependenciesSummary != nil && issue.DependenciesSummary.Blocking > 0},
	}
	for _, list := range lists {
		if !list.present {
			continue
		}
		var items []githubIssue
		if _, err := c.get(ctx, append(append([]string{}, base...), list.path...), url.Values{"per_page": {strconv.Itoa(maxRelations)}}, "", &items); err != nil {
			continue
		}
		for _, item := range items {
			relations = append(relations, githubRelation(list.kind, repository, item))
		}
	}
	return relations
}

type gitlabLinkedIssue struct {
	gitlabIssue
	IssueLinkID int64  `json:"issue_link_id"`
	LinkType    string `json:"link_type"`
}

func gitlabRelationType(linkType string) string {
	switch linkType {
	case "blocks":
		return "blocks"
	case "is_blocked_by":
		return "blocked_by"
	default:
		return "relates_to"
	}
}

// gitlabIssueLinks reads an issue's linked issues; errors leave them out.
func (c *Client) gitlabIssueLinks(ctx context.Context, repository string, number int) []Relation {
	links, err := c.gitlabLinks(ctx, repository, number)
	if err != nil {
		return nil
	}
	relations := make([]Relation, 0, len(links))
	for _, link := range links {
		summary := link.summary("issue", repository)
		relations = append(relations, Relation{Type: gitlabRelationType(link.LinkType), Repository: summary.Repository, Number: summary.Number, Title: summary.Title, State: summary.State, URL: summary.URL})
	}
	return relations
}

func (c *Client) gitlabLinks(ctx context.Context, repository string, number int) ([]gitlabLinkedIssue, error) {
	var links []gitlabLinkedIssue
	_, err := c.get(ctx, append(c.repoSegments(repository), "issues", strconv.Itoa(number), "links"), nil, "", &links)
	return links, err
}

// LinkIssues relates issue number in repository to target in
// targetRepository (the same repository when empty): relation says what
// the target is to the issue, e.g. "parent" makes the target its parent and
// "blocked_by" marks the issue as blocked by the target. remove undoes it.
func (c *Client) LinkIssues(ctx context.Context, repository string, number int, relation, targetRepository string, target int, remove bool) (ChangeResult, error) {
	if number <= 0 || target <= 0 {
		return ChangeResult{}, fmt.Errorf("both issue numbers are required")
	}
	if targetRepository == "" {
		targetRepository = repository
	}
	if strings.EqualFold(targetRepository, repository) && number == target {
		return ChangeResult{}, fmt.Errorf("an issue cannot be linked to itself")
	}
	relation = strings.ToLower(strings.TrimSpace(relation))
	switch relation {
	case "child", "subissue", "sub-issue", "sub_issues":
		relation = "sub_issue"
	case "blocked-by", "is_blocked_by":
		relation = "blocked_by"
	case "related", "relates", "relates-to":
		relation = "relates_to"
	}
	result := ChangeResult{Repository: repository, Kind: "issue", Number: number, Relation: &Relation{Type: relation, Repository: targetRepository, Number: target}, Removed: remove}
	var err error
	if c.conn.Provider == GitHub {
		err = c.linkGitHubIssues(ctx, repository, number, relation, targetRepository, target, remove)
	} else {
		err = c.linkGitLabIssues(ctx, repository, number, relation, targetRepository, target, remove)
	}
	if err != nil {
		return ChangeResult{}, err
	}
	result.URL = c.issueWebURL(repository, number)
	return result, nil
}

func (c *Client) issueWebURL(repository string, number int) string {
	if c.conn.Provider == GitHub {
		return c.webURL(repository, "issues", strconv.Itoa(number))
	}
	return c.webURL(repository, "-", "issues", strconv.Itoa(number))
}

// githubIssueID returns the internal id GitHub's relation APIs take.
func (c *Client) githubIssueID(ctx context.Context, repository string, number int) (int64, error) {
	var issue githubIssue
	if _, err := c.get(ctx, append(c.repoSegments(repository), "issues", strconv.Itoa(number)), nil, "", &issue); err != nil {
		return 0, fmt.Errorf("%s#%d: %w", repository, number, err)
	}
	if issue.PullRequest != nil {
		return 0, fmt.Errorf("%s#%d is a pull request; only issues can be linked", repository, number)
	}
	return issue.ID, nil
}

func (c *Client) linkGitHubIssues(ctx context.Context, repository string, number int, relation, targetRepository string, target int, remove bool) error {
	// Normalize to "child is a sub-issue of parent" and "blocked is blocked by blocker".
	var parentRepository, childRepository string
	var parent, child int
	switch relation {
	case "parent":
		parentRepository, parent, childRepository, child = targetRepository, target, repository, number
	case "sub_issue":
		parentRepository, parent, childRepository, child = repository, number, targetRepository, target
	case "blocked_by", "blocks":
		blockedRepository, blocked, blockerRepository, blocker := repository, number, targetRepository, target
		if relation == "blocks" {
			blockedRepository, blocked, blockerRepository, blocker = targetRepository, target, repository, number
		}
		blockerID, err := c.githubIssueID(ctx, blockerRepository, blocker)
		if err != nil {
			return err
		}
		segments := append(c.repoSegments(blockedRepository), "issues", strconv.Itoa(blocked), "dependencies", "blocked_by")
		if remove {
			_, err = c.do(ctx, http.MethodDelete, append(segments, strconv.FormatInt(blockerID, 10)), nil, "", nil, nil)
		} else {
			_, err = c.do(ctx, http.MethodPost, segments, nil, "", map[string]any{"issue_id": blockerID}, nil)
		}
		return err
	case "relates_to":
		return fmt.Errorf("GitHub has no \"relates to\" link; mention the other issue (owner/name#number) in a comment instead")
	default:
		return fmt.Errorf("relation must be one of %s", strings.Join(RelationTypes, ", "))
	}
	childID, err := c.githubIssueID(ctx, childRepository, child)
	if err != nil {
		return err
	}
	if remove {
		_, err = c.do(ctx, http.MethodDelete, append(c.repoSegments(parentRepository), "issues", strconv.Itoa(parent), "sub_issue"), nil, "", map[string]any{"sub_issue_id": childID}, nil)
		return err
	}
	_, err = c.do(ctx, http.MethodPost, append(c.repoSegments(parentRepository), "issues", strconv.Itoa(parent), "sub_issues"), nil, "", map[string]any{"sub_issue_id": childID}, nil)
	return err
}

func (c *Client) linkGitLabIssues(ctx context.Context, repository string, number int, relation, targetRepository string, target int, remove bool) error {
	linkType := ""
	switch relation {
	case "relates_to":
		linkType = "relates_to"
	case "blocks":
		linkType = "blocks"
	case "blocked_by":
		linkType = "is_blocked_by"
	case "parent", "sub_issue":
		return fmt.Errorf("GitLab sets parents through epics and tasks, which cannot be changed here; use relates_to, blocks or blocked_by")
	default:
		return fmt.Errorf("relation must be one of %s", strings.Join(RelationTypes, ", "))
	}
	segments := append(c.repoSegments(repository), "issues", strconv.Itoa(number), "links")
	if remove {
		links, err := c.gitlabLinks(ctx, repository, number)
		if err != nil {
			return err
		}
		for _, link := range links {
			summary := link.summary("issue", repository)
			if summary.Number == target && strings.EqualFold(summary.Repository, targetRepository) {
				_, err := c.do(ctx, http.MethodDelete, append(segments, strconv.FormatInt(link.IssueLinkID, 10)), nil, "", nil, nil)
				return err
			}
		}
		return fmt.Errorf("%s#%d is not linked to %s#%d", repository, number, targetRepository, target)
	}
	var project struct {
		ID int64 `json:"id"`
	}
	if _, err := c.get(ctx, c.repoSegments(targetRepository), nil, "", &project); err != nil {
		if errors.Is(err, ErrNotFound) {
			return fmt.Errorf("%s: %w", targetRepository, err)
		}
		return err
	}
	_, err := c.do(ctx, http.MethodPost, segments, nil, "", map[string]any{"target_project_id": project.ID, "target_issue_iid": target, "link_type": linkType}, nil)
	return err
}
