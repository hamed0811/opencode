# Default Skills and Workflow Templates

The app should ship with reusable skill packs and task templates rather than start
with an empty workspace.

## Starter packs
- Daily planning: priorities, time blocks, breaks and review.
- Software engineering: inspect, plan, implement, test, review and report.
- Field/data intake: structured fields, validation, attachments and import/export.
- Research: source evaluation and evidence-based comparisons.
- Office documents: spreadsheet, Word and PDF production.
- Motion graphics: storyboard, scene breakdown, captions and export brief.
- Project management: milestones, risks, dependencies and status.

## Template-driven forms
Each template defines field IDs, Persian labels, field types, required flags and
optional choices. The renderer must validate input before creating a task. File
fields must use safe file handling and never execute uploaded content.

## Integration roadmap
1. Register built-in skill packs at startup.
2. Expose a skills picker and task template picker.
3. Render form fields from template metadata.
4. Bind selected skills and validated inputs to the orchestrator task context.
5. Persist template ID and field values with the run.
6. Implement file upload/export controls.
7. Add task scheduling only with explicit user configuration and permission.
8. Add automated tests for templates, validation and skill selection.

Skills describe behavior. They do not grant capabilities or bypass connector
approvals, security checks, or user consent.
