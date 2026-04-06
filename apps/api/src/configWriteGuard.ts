export interface ConfigWriteGuardInput {
  allowConfigWrites: boolean;
  onDenied: () => void;
  sendConfigWritesDisabled: () => void;
}

export const enforceConfigWritesEnabled = (input: ConfigWriteGuardInput): boolean => {
  if (input.allowConfigWrites) {
    return true;
  }

  input.onDenied();
  input.sendConfigWritesDisabled();
  return false;
};
