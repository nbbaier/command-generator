# Agent Guidelines for Raycast Command Generator

## Build & Development Commands

```bash
npm run build          # Build extension
npm run dev           # Start development mode
npm run lint          # Run ESLint
npm run fix-lint      # Fix ESLint issues
```

## Code Style Guidelines

- **TypeScript**: Strict mode enabled, use explicit types
- **Formatting**: Prettier with 120 char width, double quotes
- **Imports**: Use relative paths, group by external then internal
- **Naming**: PascalCase for types/interfaces, camelCase for functions/variables
- **Error Handling**: Use custom error classes (e.g., `InterpreterError`)
- **Comments**: Minimal, code should be self-documenting

## Project Architecture

- **CommandSpec System**: JSON specifications executed by interpreter
- **Operation Types**: httpRequest, shell, transform, fileRead, fileWrite, clipboard, open, showToast, showHUD
- **Security**: Allowlisted operations only, no eval(), file access restricted
- **UI Modes**: list, form, detail, view

## Key Patterns

- Use `randomUUID()` for dynamic IDs, fixed strings for templates
- Store operation results in context variables via `outputVar`
- Template strings use Handlebars syntax: `{{variableName}}`
- Environment variables accessed via `{{env.VAR_NAME}}`
- Always validate CommandSpec before execution

## Raycast API Usage

- Use `@raycast/api` for UI components and utilities
- Use `@raycast/utils` for helper functions
- Access extension paths via `environment.supportPath` and `environment.assetsPath`
