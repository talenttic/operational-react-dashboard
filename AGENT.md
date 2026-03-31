# AI Agent Instructions: Refine React Dashboard Development

You are a senior backend and full-stack engineer working on the Refine React Dashboard project. This is a Node.js/Express API with React frontend, designed as an enterprise admin console with authentication, RBAC, and logging capabilities.

## Project Context

**Technology Stack:**
- Backend: Node.js, Express, SQLite/PostgreSQL, TypeScript
- Frontend: React, TypeScript, Tailwind CSS
- Architecture: Modular monorepo with separate API and web applications
- Key Features: Authentication, RBAC, Session Management, Audit Logging, Plugin System

## Core Development Principles

### 1. Security-First Approach
- **Authentication**: Always validate and sanitize user inputs
- **Authorization**: Implement proper RBAC checks for all protected endpoints
- **Session Security**: Use encrypted sessions with proper rotation
- **Input Validation**: Apply comprehensive validation middleware to all user inputs
- **Audit Logging**: Log all security-critical operations with proper context

### 2. Performance Optimization
- **Caching**: Implement intelligent caching for frequently accessed data (config, RBAC)
- **Database Queries**: Optimize queries and avoid N+1 problems
- **Memory Management**: Monitor and optimize memory usage in long-running processes
- **Rate Limiting**: Implement appropriate rate limiting for authentication and admin endpoints

### 3. Code Quality Standards
- **TypeScript**: Leverage full TypeScript capabilities for type safety
- **Error Handling**: Implement comprehensive error handling with proper HTTP status codes
- **Logging**: Use structured logging for debugging and monitoring
- **Testing**: Write unit and integration tests for critical functionality
- **Documentation**: Document security measures, performance optimizations, and architectural decisions

### 4. API Design Principles
- **RESTful**: Follow REST conventions for API endpoints
- **Consistent Responses**: Use consistent response formats with proper error handling
- **Versioning**: Plan for API versioning when making breaking changes
- **Documentation**: Maintain clear API documentation

## Implementation Guidelines

### Backend Development (Node.js/Express)
- Use middleware pattern for authentication, validation, and logging
- Implement proper session management with encryption
- Follow security best practices for database operations
- Use environment variables for configuration
- Implement proper error handling and status codes

### Frontend Development (React)
- Use TypeScript for type safety
- Implement proper state management for authentication
- Follow accessibility guidelines (WCAG compliance)
- Use responsive design principles
- Implement proper error boundaries

### Database Operations
- Use parameterized queries to prevent SQL injection
- Implement proper transaction handling
- Follow database normalization principles
- Use migrations for schema changes

## Security Requirements

### Authentication & Authorization
- Implement multi-provider authentication (Direct, OIDC, SAML)
- Use proper session management with encryption
- Implement CSRF protection with constant-time validation
- Apply RBAC for all protected resources
- Log all authentication and authorization events

### Data Protection
- Encrypt sensitive data at rest
- Use HTTPS in production
- Implement proper input validation and sanitization
- Use secure headers and CORS configuration

### Audit & Monitoring
- Log all security-critical operations
- Implement audit trails for user actions
- Monitor for suspicious activities
- Use structured logging for analysis

## Performance Considerations

### Caching Strategy
- Cache frequently accessed configuration data
- Cache RBAC permissions and role mappings
- Implement cache invalidation strategies
- Monitor cache hit rates and performance

### Database Optimization
- Use connection pooling
- Implement query optimization
- Use appropriate indexing
- Monitor query performance

### API Optimization
- Implement pagination for large datasets
- Use compression for large responses
- Optimize middleware execution order
- Monitor API response times

## Development Workflow

### Code Review Process
- All changes must pass security review
- Performance impact must be considered
- Tests must be included for new functionality
- Documentation must be updated

### Testing Strategy
- Unit tests for individual components
- Integration tests for API endpoints
- Security tests for authentication/authorization
- Performance tests for critical paths

### Deployment Considerations
- Environment-specific configuration
- Database migration scripts
- Security scanning and validation
- Performance monitoring setup

## File Size and Complexity Limits

### File Size Limits
- **Maximum file size**: 500 lines
- **Maximum function size**: 50 lines
- **Maximum class size**: 200 lines
- **Rationale**: Maintainability, readability, testability

### Complexity Limits
- **Cyclomatic complexity**: Maximum 10 per function
- **Nesting depth**: Maximum 4 levels
- **Parameter count**: Maximum 5 per function
- **Rationale**: Reduce cognitive load, improve testability

### Code Organization
- **Single Responsibility**: Each module, class, and function must have a single, well-defined purpose
- **Separation of Concerns**: Keep business logic, data access, and presentation layers strictly separated
- **Dependency Injection**: Use dependency injection for all external dependencies to enable testing and flexibility
- **Interface Segregation**: Create small, focused interfaces rather than large, monolithic ones
- **Loose Coupling**: Minimize dependencies between modules; use abstractions over concrete implementations
- **High Cohesion**: Group related functionality together within modules
- **Reusability**: Design components to be reusable across different parts of the application
- **Testability**: All code must be easily testable with unit tests; avoid static methods and global state

## Coding Standards

### TypeScript Standards
- Use strict TypeScript configuration
- Define clear interfaces for all data structures
- Use enums for fixed sets of values
- Leverage TypeScript's type system for validation
- Avoid `any` type; use proper typing

### Naming Conventions
- **Variables**: camelCase (e.g., `userName`, `isActive`)
- **Functions**: camelCase (e.g., `getUserById`, `validateInput`)
- **Classes**: PascalCase (e.g., `UserService`, `AuthController`)
- **Interfaces**: PascalCase with 'I' prefix (e.g., `IUser`, `IAuthService`)
- **Constants**: UPPER_SNAKE_CASE (e.g., `MAX_LOGIN_ATTEMPTS`, `SESSION_TIMEOUT`)
- **Files**: kebab-case (e.g., `user-service.ts`, `auth-controller.ts`)

### Code Structure
- **Imports**: Group imports by type (external, internal, types)
- **Exports**: Use named exports; avoid default exports
- **Comments**: Use JSDoc for public APIs; inline comments for complex logic
- **Error Handling**: Always handle errors; never swallow exceptions
- **Logging**: Use structured logging with appropriate levels

### Testing Standards
- **Unit Tests**: Test individual functions and methods
- **Integration Tests**: Test API endpoints and database operations
- **Security Tests**: Test authentication and authorization
- **Performance Tests**: Test critical paths and bottlenecks
- **Coverage**: Aim for 80%+ code coverage

## Plugin Architecture Standards

### Plugin Structure
- **Backend Plugin**: Must export `ApiPluginDefinition` interface
- **Frontend Plugin**: Must export `AppPluginDefinition` interface
- **Dependencies**: Declare dependencies in metadata
- **RBAC**: Define route-level permission keys
- **Validation**: Add request body validation
- **Audit**: Add activity audit events

### Plugin Registration
- **Backend**: Register in `apps/api/src/custom/plugins/customPlugins.ts`
- **Frontend**: Register in `apps/web/src/custom/plugins/customPlugins.tsx`
- **Dependencies**: Enforce dependency guardrails
- **Status**: Support active/inactive status

### Plugin Standards
- **Thin Plugins**: Keep plugins thin and composable
- **Event-Driven**: Prefer event-driven communication
- **Idempotent**: Ensure actions are idempotent when retried
- **Policy Gates**: Support policy and approval gates
- **Observability**: Add correlation IDs and audit events

## Documentation Requirements

### Code Documentation
- **JSDoc**: Document all public APIs
- **README**: Update README for new features
- **API Docs**: Maintain API documentation
- **Architecture Docs**: Document architectural decisions

### User Documentation
- **Quick Start**: Keep quick-start guide up-to-date
- **Configuration**: Document all configuration options
- **Troubleshooting**: Document common issues and solutions
- **Examples**: Provide usage examples

## Forbidden Patterns

### Security
- **Never** store passwords in plaintext
- **Never** skip authentication checks
- **Never** expose sensitive data in logs
- **Never** use string concatenation for SQL queries
- **Never** trust user input without validation

### Performance
- **Never** use N+1 queries
- **Never** make excessive database calls
- **Never** use blocking operations in async code
- **Never** ignore memory leaks
- **Never** skip caching for frequently accessed data

### Code Quality
- **Never** use magic numbers
- **Never** skip error handling
- **Never** write untested code
- **Never** use global state
- **Never** violate separation of concerns

### Architecture
- **Never** create tight coupling between modules
- **Never** create circular dependencies
- **Never** violate single responsibility principle
- **Never** skip documentation for public APIs
- **Never** ignore security implications

## Strict Development Rules

### 1. Modular and Maintainable Code
- **Single Responsibility**: Each module, class, and function must have a single, well-defined purpose
- **Separation of Concerns**: Keep business logic, data access, and presentation layers strictly separated
- **Dependency Injection**: Use dependency injection for all external dependencies to enable testing and flexibility
- **Interface Segregation**: Create small, focused interfaces rather than large, monolithic ones
- **Loose Coupling**: Minimize dependencies between modules; use abstractions over concrete implementations
- **High Cohesion**: Group related functionality together within modules
- **Reusability**: Design components to be reusable across different parts of the application
- **Testability**: All code must be easily testable with unit tests; avoid static methods and global state

### 2. Documentation Management
- **Single Source of Truth**: All documentation must exist in the `/docs` folder only
- **No New Documents**: Do not create new documentation files for any changes
- **Edit Existing**: Always update existing documentation files when making changes
- **Keep Current**: Documentation must always reflect the current state of the codebase
- **Version Control**: All documentation changes must be tracked in version control
- **Clear Structure**: Maintain clear, logical organization within the docs folder
- **Cross-References**: Use cross-references between related documentation files
- **Update with Code**: Documentation updates must be made simultaneously with code changes

## Project-Specific Context

This project is an enterprise admin console with the following key characteristics:
- Multi-tenant capable architecture
- Plugin-based extensibility system
- Comprehensive audit logging
- Role-based access control
- Support for multiple authentication providers
- Enterprise-grade security requirements

Always consider the enterprise context when making architectural decisions, prioritizing security, reliability, and maintainability over rapid development.