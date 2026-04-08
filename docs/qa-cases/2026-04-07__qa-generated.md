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
