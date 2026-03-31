# Manual/AI Testing Plugin Conversion Plan

**Version**: 1.0  
**Last Updated**: 2026-03-30  
**Status**: Draft - Pending Implementation

---

## Executive Summary

This document defines the plan to convert the Manual Testing and AI Testing functionality into a standalone plugin. The QA Runner is currently a core page that should be extracted into a plugin to maintain clean separation between core template and solution-specific functionality.

**Critical Rule**: Core template should not contain testing-specific logic.

---

## Current State Analysis

### Current Implementation

**File**: `apps/web/src/pages/ManualTestingPage.tsx`
- **Size**: 1,100+ lines (exceeds AGENT.md 500-line limit)
- **Features**:
  - Manual QA suite execution
  - AI-driven test generation
  - Playwright integration
  - Test case management
  - Evidence collection
  - Run history tracking
  - Report generation (JSON/Markdown)
  - Webhook notifications
  - Archive/restore functionality
  - Intelligent review
  - Fix proposals
  - Automation strategies

**File**: `apps/web/src/pages/AiTestingPage.tsx`
- **Size**: Likely similar to ManualTestingPage
- **Features**: AI-specific testing functionality

**File**: `apps/web/src/pages/StakeholderDocsPage.tsx`
- **Size**: 150+ lines
- **Features**: Stakeholder documentation display

### Problems with Current Implementation

1. **File Size**: ManualTestingPage.tsx is 1,100+ lines (exceeds 500-line limit)
2. **Core Integration**: Testing logic is in core pages, not plugins
3. **Mixed Concerns**: Manual and AI testing are mixed together
4. **No Plugin Structure**: Not following plugin architecture standards
5. **Missing Plugin Standards**: Not registered as a plugin

---

## Plugin Conversion Plan

### Phase 1: Plugin Structure Creation

#### 1.1 Create Plugin Directory Structure

```
plugins/qa-runner/
├── api/                          # Backend plugin
│   ├── index.ts                  # Plugin entry point
│   ├── routes.ts                 # API routes
│   ├── services.ts               # Business logic
│   ├── models.ts                 # Data models
│   └── types.ts                  # TypeScript types
├── web/                          # Frontend plugin
│   ├── index.tsx                 # Plugin entry point
│   ├── pages/                    # Plugin pages
│   │   ├── ManualTestingPage.tsx # Manual testing page
│   │   ├── AiTestingPage.tsx     # AI testing page
│   │   └── QaRunnerPage.tsx      # Combined QA runner page
│   ├── components/               # Plugin components
│   │   ├── SuiteSelector.tsx     # Suite selection component
│   │   ├── CaseList.tsx          # Case list component
│   │   ├── CaseDetail.tsx        # Case detail component
│   │   ├── RunHistory.tsx        # Run history component
│   │   ├── EvidenceCollector.tsx # Evidence collection component
│   │   ├── ReportGenerator.tsx   # Report generation component
│   │   └── AiTestGenerator.tsx   # AI test generation component
│   └── types.ts                  # TypeScript types
├── package.json                  # Plugin package
├── README.md                     # Plugin documentation
├── tsconfig.json                 # TypeScript configuration
└── tests/                        # Plugin tests
    ├── api/                      # Backend tests
    └── web/                      # Frontend tests
```

#### 1.2 Create Plugin package.json

```json
{
  "name": "@refine-dashboard/plugin-qa-runner",
  "version": "1.0.0",
  "description": "QA Runner plugin for manual and AI-driven testing",
  "main": "api/index.ts",
  "web": "web/index.tsx",
  "types": "api/index.d.ts",
  "scripts": {
    "build": "tsc",
    "test": "jest",
    "lint": "eslint . --ext .ts,.tsx"
  },
  "dependencies": {
    "express": "^4.18.0",
    "react": "^18.2.0"
  },
  "peerDependencies": {
    "@refine-dashboard/core": "^1.0.0"
  },
  "keywords": ["refine-dashboard", "plugin", "qa", "testing", "manual", "ai"],
  "author": "Your Name",
  "license": "MIT"
}
```

### Phase 2: Code Refactoring

#### 2.1 Split ManualTestingPage.tsx

**Current**: 1,100+ lines in one file  
**Target**: Multiple files under 500 lines each

**Split Strategy**:

1. **SuiteSelector.tsx** (~100 lines)
   - Suite selection dropdown
   - Suite loading
   - Suite duplication
   - Suite archiving/deletion

2. **CaseList.tsx** (~150 lines)
   - Case filtering (incomplete/all/completed)
   - Case list display
   - Case selection
   - Case status pills

3. **CaseDetail.tsx** (~200 lines)
   - Case title and description
   - Step checklist
   - Status management (passed/failed/blocked)
   - Notes editing
   - Evidence collection

4. **RunHistory.tsx** (~100 lines)
   - Run history display
   - Run opening
   - Run status display

5. **EvidenceCollector.tsx** (~100 lines)
   - Evidence type selection
   - Evidence label/reference input
   - Evidence list display

6. **ReportGenerator.tsx** (~100 lines)
   - JSON report download
   - Markdown report download
   - Webhook notification

7. **AiTestGenerator.tsx** (~200 lines)
   - Test generation prompt
   - Test type selection
   - Generation job management
   - Intelligent review
   - Fix proposals
   - Automation strategies

8. **ManualTestingPage.tsx** (~150 lines)
   - Page layout
   - Component composition
   - State management

9. **AiTestingPage.tsx** (~150 lines)
   - AI-specific layout
   - AI component composition
   - AI state management

10. **QaRunnerPage.tsx** (~100 lines)
    - Combined page layout
    - Mode switching (manual/ai)
    - Component composition

#### 2.2 Extract API Logic

**Create API Plugin**:

1. **routes.ts** (~200 lines)
   - Suite management routes
   - Case management routes
   - Run management routes
   - Evidence routes
   - Report routes
   - AI generation routes

2. **services.ts** (~300 lines)
   - Suite service
   - Case service
   - Run service
   - Evidence service
   - Report service
   - AI generation service

3. **models.ts** (~100 lines)
   - Suite model
   - Case model
   - Run model
   - Evidence model
   - Report model

4. **types.ts** (~100 lines)
   - TypeScript type definitions

### Phase 3: Plugin Registration

#### 3.1 Backend Plugin Registration

**File**: `apps/api/src/custom/plugins/customPlugins.ts`

```typescript
import { qaRunnerApiPlugin } from "../../../plugins/qa-runner/api";

export const customApiPlugins: ApiPluginDefinition[] = templateModeEnabled
  ? []
  : [
      // ... existing plugins
      qaRunnerApiPlugin,
    ];
```

#### 3.2 Frontend Plugin Registration

**File**: `apps/web/src/custom/plugins/customPlugins.tsx`

```typescript
import { QaRunnerPage } from "../../../plugins/qa-runner/web/pages/QaRunnerPage";

export const customPlugins: AppPluginDefinition[] = [
  // ... existing plugins
  {
    id: "qa-runner",
    name: "QA Runner",
    status: templateModeEnabled ? "inactive" : "active",
    description: "Manual and AI-driven testing with Playwright integration.",
    resource: { name: "qa", list: "/qa" },
    route: {
      path: "/qa/*",
      render: () => <QaRunnerPage />,
    },
  },
];
```

### Phase 4: Route Migration

#### 4.1 Update App.tsx Routes

**Before**:
```typescript
<Route path="/manual-testing" element={<ManualTestingPage />} />
<Route path="/ai-testing" element={<AiTestingPage />} />
```

**After**:
```typescript
<Route path="/qa" element={<QaRunnerPage />} />
<Route path="/qa/manual" element={<ManualTestingPage />} />
<Route path="/qa/ai" element={<AiTestingPage />} />
```

#### 4.2 Update Navigation

**Before**:
```typescript
"/manual-testing": "Manual Testing",
"/ai-testing": "AI Testing",
```

**After**:
```typescript
"/qa": "QA Runner",
"/qa/manual": "Manual Testing",
"/qa/ai": "AI Testing",
```

### Phase 5: Documentation Update

#### 5.1 Update StakeholderDocsPage.tsx

**Current Issues**:
- Too brief (150 lines)
- Missing key information
- Not professional enough
- Missing architecture details
- Missing deployment information
- Missing security information

**Target**: Professional stakeholder documentation (400+ lines)

**New Sections**:

1. **Executive Summary**
   - Project overview
   - Key capabilities
   - Target audience

2. **Architecture Overview**
   - System architecture diagram
   - Component overview
   - Data flow
   - Integration points

3. **Security & Compliance**
   - Authentication methods
   - Authorization model
   - Data protection
   - Audit logging
   - Compliance standards

4. **Deployment & Operations**
   - Deployment options
   - Environment configuration
   - Monitoring & alerting
   - Backup & recovery
   - Scaling considerations

5. **Plugin Ecosystem**
   - Available plugins
   - Plugin architecture
   - Plugin development guide
   - Plugin distribution

6. **Integration Guide**
   - API documentation
   - Webhook integration
   - External system integration
   - Authentication integration

7. **Performance & Scalability**
   - Performance benchmarks
   - Scaling strategies
   - Caching strategies
   - Database optimization

8. **Support & Maintenance**
   - Support channels
   - Maintenance schedule
   - Upgrade process
   - Troubleshooting guide

9. **Roadmap & Future**
   - Current version features
   - Planned features
   - Timeline
   - Feedback mechanism

10. **Contact & Resources**
    - Team contacts
    - Documentation links
    - Training resources
    - Community resources

---

## Implementation Steps

### Step 1: Create Plugin Structure (Week 1)
- [ ] Create `plugins/qa-runner/` directory
- [ ] Create `plugins/qa-runner/api/` directory
- [ ] Create `plugins/qa-runner/web/` directory
- [ ] Create `plugins/qa-runner/package.json`
- [ ] Create `plugins/qa-runner/README.md`

### Step 2: Extract API Logic (Week 2)
- [ ] Create `plugins/qa-runner/api/routes.ts`
- [ ] Create `plugins/qa-runner/api/services.ts`
- [ ] Create `plugins/qa-runner/api/models.ts`
- [ ] Create `plugins/qa-runner/api/types.ts`
- [ ] Create `plugins/qa-runner/api/index.ts`

### Step 3: Extract Frontend Logic (Week 3)
- [ ] Create `plugins/qa-runner/web/components/SuiteSelector.tsx`
- [ ] Create `plugins/qa-runner/web/components/CaseList.tsx`
- [ ] Create `plugins/qa-runner/web/components/CaseDetail.tsx`
- [ ] Create `plugins/qa-runner/web/components/RunHistory.tsx`
- [ ] Create `plugins/qa-runner/web/components/EvidenceCollector.tsx`
- [ ] Create `plugins/qa-runner/web/components/ReportGenerator.tsx`
- [ ] Create `plugins/qa-runner/web/components/AiTestGenerator.tsx`

### Step 4: Create Plugin Pages (Week 4)
- [ ] Create `plugins/qa-runner/web/pages/ManualTestingPage.tsx`
- [ ] Create `plugins/qa-runner/web/pages/AiTestingPage.tsx`
- [ ] Create `plugins/qa-runner/web/pages/QaRunnerPage.tsx`
- [ ] Create `plugins/qa-runner/web/index.tsx`

### Step 5: Register Plugin (Week 5)
- [ ] Update `apps/api/src/custom/plugins/customPlugins.ts`
- [ ] Update `apps/web/src/custom/plugins/customPlugins.tsx`
- [ ] Update `apps/web/src/app/App.tsx` routes
- [ ] Update navigation labels

### Step 6: Update Documentation (Week 6)
- [ ] Update `apps/web/src/pages/StakeholderDocsPage.tsx`
- [ ] Create `docs/qa-runner-plugin.md`
- [ ] Update `docs/plugin-distribution-architecture.md`
- [ ] Update `docs/checklist_v2.md`

### Step 7: Testing & Validation (Week 7)
- [ ] Test plugin installation
- [ ] Test plugin activation/deactivation
- [ ] Test manual testing functionality
- [ ] Test AI testing functionality
- [ ] Test report generation
- [ ] Test evidence collection

### Step 8: Deployment (Week 8)
- [ ] Deploy plugin to production
- [ ] Monitor plugin performance
- [ ] Gather user feedback
- [ ] Iterate on improvements

---

## Benefits

### For Core Template
1. **Cleaner Codebase**: Testing logic removed from core
2. **Smaller Core**: Reduced core template size
3. **Better Separation**: Clear separation between core and plugins
4. **Easier Updates**: Core updates don't affect testing functionality

### For Users
1. **Optional Installation**: Users can choose to install QA Runner
2. **Flexible Deployment**: Deploy only what you need
3. **Better Performance**: Smaller core, faster loading
4. **Easier Maintenance**: Separate testing updates from core updates

### For Developers
1. **Plugin Development**: Easy to develop and test plugins
2. **Code Reusability**: Components can be reused
3. **Better Testing**: Isolated testing for QA Runner
4. **Clearer Architecture**: Clear separation of concerns

---

## Risks & Mitigations

### Risk 1: Breaking Changes
**Mitigation**: 
- Maintain backward compatibility
- Provide migration guide
- Support both old and new routes during transition

### Risk 2: Performance Impact
**Mitigation**:
- Lazy load plugin components
- Optimize bundle size
- Monitor performance metrics

### Risk 3: User Confusion
**Mitigation**:
- Clear documentation
- Migration guide
- Training resources
- Support channels

### Risk 4: Integration Issues
**Mitigation**:
- Thorough testing
- Staged rollout
- Rollback plan
- Monitoring & alerting

---

## Success Criteria

### Technical Criteria
- [ ] ManualTestingPage.tsx split into multiple files under 500 lines
- [ ] Plugin registered and functional
- [ ] All existing functionality preserved
- [ ] No breaking changes for users
- [ ] Performance maintained or improved

### User Criteria
- [ ] Users can install/uninstall QA Runner plugin
- [ ] Users can enable/disable QA Runner plugin
- [ ] Manual testing functionality works as before
- [ ] AI testing functionality works as before
- [ ] Report generation works as before

### Documentation Criteria
- [ ] Stakeholder docs updated to professional standard
- [ ] Plugin documentation created
- [ ] Migration guide created
- [ ] Training resources available

---

## Next Steps

1. **Review Plan**: Review this plan with stakeholders
2. **Get Approval**: Get approval to proceed
3. **Start Implementation**: Begin with Step 1
4. **Regular Updates**: Provide weekly progress updates
5. **Gather Feedback**: Collect feedback during implementation
6. **Iterate**: Make improvements based on feedback

---

## Notes

- **File Size Limits**: All files must be under 500 lines (per AGENT.md)
- **Plugin Standards**: Must follow plugin architecture standards
- **Backward Compatibility**: Must maintain backward compatibility
- **Documentation**: Must update all relevant documentation
- **Testing**: Must test all functionality thoroughly