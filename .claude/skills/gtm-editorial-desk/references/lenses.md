# Lenses

A lens is one reader and the one question they own. Define them in `getfound.config.yaml`:

```yaml
gtm:
  lenses:
    - id: outcomes
      site: acme.com/guides          # where this lens publishes (one site or section each)
      reader: Owner paying the bill
      question: What does it cost and when does it pay back?
      give: A formula with their own numbers
    - id: deployment
      site: docs.acme.com
      reader: Technical person at a small company, or a freelancer
      question: How do I put this live safely?
      give: Ordered steps, rollback, checklist
```

With no lenses configured, GetFound uses one lens per persona in the config.

Example lens set for an AI product (adapt, don't copy):

| Lens | Reader | Question it owns | Give them |
| --- | --- | --- | --- |
| Distribution | GTM engineer, allergic to vague claims | How do I reach people with this and prove what worked? | Tested SQL, schemas, webhooks |
| Product | Product manager with taste | Should we build this, and what must we decide first? | A one-page spec, a decision |
| AI quality | PM responsible for AI quality | How good is good enough? | A graded test set |
| Deployment | Technical person at a small company | How do I put this live safely? | Ordered steps, rollback, checklist |
| Adoption | Team lead with unused seats | Why did people stop using it? | A two-week plan |
| Enablement | Trainer or manager | How do I teach this for one job? | A session plan, better prompts |
| Outcomes | Owner paying the bill | What does it cost and when does it pay back? | A formula with their own numbers |
| Customer success | Customer success manager | How does this help me keep accounts? | A playbook for one moment |

Topics that overlap belong inside one lens, not two. Several sites that all funnel to one place can count as doorway or scaled content: give each site its own audience and purpose, and do not link them together to lift rankings.
