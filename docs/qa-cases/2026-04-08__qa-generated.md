# Generated QA

Source prompt: File changes detected

## Test Cases

### 1. Primary Happy Path

Use case: File changes detected: execute intended success path end-to-end.

Expected result: Flow completes successfully and target state is visible.

Steps:
1. Open target screen
2. Complete required user actions
3. Verify success outcome

### 2. Input Validation Path

Use case: File changes detected: validate invalid or incomplete input handling.

Expected result: Validation message is shown and action is blocked.

Steps:
1. Enter invalid or partial input
2. Submit action
3. Verify clear validation feedback

### 3. Recovery and Retry Path

Use case: File changes detected: recover from transient failure and retry.

Expected result: User can retry and successfully complete the flow.

Steps:
1. Trigger a recoverable failure
2. Use retry/reload action
3. Verify flow completes after retry

## [theme-presets] Theme Presets
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin selects a preset theme and sees UI colors update.
- Expected: UI uses preset surfaces/ink colors after save and reload.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: open Settings → Theme and select a preset (e.g., Ocean).
- [ ] Functional flow: save configuration, refresh the page, and confirm preset styling persists.
- [ ] Console check: verify no browser console errors during save.
- [ ] Network/API check: verify `PUT /config/admin` payload includes `branding.theme.preset`.
- [ ] Expected result verification: surfaces and ink colors match the selected preset.

## [theme-primary-color] Primary Color Picker
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin chooses a primary color using a color picker.
- Expected: Primary color value updates and palette swatches change.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: use the color picker to select a new primary color.
- [ ] Expected result verification: hex input updates and palette swatches change accordingly.

## [theme-contrast] High Contrast Mode
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin enables high contrast for accessibility.
- Expected: High contrast palette applies and persists.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: enable High contrast mode and save configuration.
- [ ] Functional flow: refresh the page and confirm high contrast styling persists.
- [ ] Console check: verify no browser console errors during save.
- [ ] Network/API check: verify `PUT /config/admin` payload includes `branding.theme.highContrast`.
- [ ] Expected result verification: text/background contrast increases visibly.

## [theme-custom] Custom Theme Scheme
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin defines a custom scheme for light and dark modes.
- Expected: Custom colors apply and persist for both modes.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: enable Use custom scheme and adjust light/dark palette colors.
- [ ] Functional flow: save configuration and refresh.
- [ ] Functional flow: toggle light/dark mode and confirm palettes apply accordingly.
- [ ] Console check: verify no browser console errors during save.
- [ ] Network/API check: verify `PUT /config/admin` payload includes `branding.theme.customLight` and `customDark`.
- [ ] Expected result verification: custom colors persist after reload.
