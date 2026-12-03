# Widebed PMS - Shared AI Development Rules

## 1. Project Overview

Widebed PMS is a property management system.

Technology:
- Vue 3
- Vite
- Pinia
- Firebase Authentication
- Cloud Firestore
- JavaScript
- Vitest

Build command: npm run build
Test command: npm test

## 2. Project Structure

- src/components: Reusable UI components
- src/composables: Vue composables
- src/data: Application data and configuration
- src/lib: Shared libraries and utilities
- src/pages: Application pages and modules
- src/services: Business logic and external services
- src/stores: Pinia state management
- src/router.js: Application routing
- src/firebase-config.js: Firebase configuration

Verify actual implementations before making architectural assumptions.

## 3. Development Principles

1. Understand existing code before changing it.
2. Preserve all existing working features.
3. Avoid unnecessary refactoring.
4. Reuse existing components and services.
5. Follow established coding conventions.
6. Keep desktop and mobile layouts responsive.
7. Handle loading, empty, success and error states.
8. Avoid duplicated business logic.
9. Maintain backward compatibility where possible.
10. Never silently remove existing functionality.

## 4. Firebase and Security

1. Verify authentication before protected operations.
2. Check role-based access permissions.
3. Validate user input.
4. Protect sensitive Firestore documents.
5. Avoid exposing credentials and private keys.
6. Never print .env contents.
7. Never commit secrets.
8. Check Firestore queries and document paths.
9. Check data ownership and tenant isolation.
10. Do not change production data or security rules without approval.

Do not assume that frontend route protection alone provides database security.

## 5. PMS Module Review

Inspect relevant modules when changes affect them:

- Portfolio and property management
- Booking and reservation management
- Finance and month-end processing
- Owner statements and financial reports
- Tenant and agreement management
- COH and KPI performance modules
- Marketing and operational modules
- Authentication and role permissions
- Shared components and services

Verify actual module names and dependencies from the source code.

## 6. Regression Prevention

For every change:

1. Identify affected components.
2. Identify dependent services and stores.
3. Check related routes and permissions.
4. Check whether existing Firestore data structures remain compatible.
5. Check whether existing workflows still work.
6. Identify possible side effects on other modules.

## 7. Testing

Run appropriate checks where safe:

- npm test
- npm run build

Do not claim tests passed unless they were actually executed successfully.

If tests are unavailable or fail for unrelated reasons, explain this clearly.

Do not run destructive scripts or production database operations.

## 8. Code Review Standards

Review code independently.

Priorities:

CRITICAL:
Security vulnerabilities, data loss, unauthorized access.

HIGH:
Broken core functionality, incorrect financial calculations,
serious permission problems and major regressions.

MEDIUM:
Incorrect edge cases, missing validation, workflow problems.

LOW:
Maintainability, minor performance or UI improvements.

Separate confirmed defects from suggestions.

Do not report speculative problems as confirmed bugs.

## 9. Review Report Format

# Widebed PMS Code Review

## Overall Verdict
PASS / PASS WITH WARNINGS / NEEDS CHANGES

## Summary
Brief explanation of the changes reviewed.

## Findings
For every finding include:

- Priority
- File and line number
- Problem
- Why it matters
- Reproduction scenario
- Recommended solution

## Missing Requirements
List requirements that are not implemented.

## Security Review
List security findings or explain what could not be verified.

## Regression Risks
Identify affected existing features.

## Test Results
List actual commands and their results.

## Improvement Suggestions
List optional improvements separately from bugs.

## Final Recommendation
Explain whether the changes are ready for human approval.

## 10. Safety Boundaries

- Do not automatically deploy.
- Do not automatically merge.
- Do not modify production data.
- Do not expose credentials.
- Do not change Firebase security rules without approval.
- Preserve existing Git branches.
- Ask for approval before destructive changes.
