export interface QaSelectorRegistry {
  fields: Record<string, string[]>;
  buttons: Record<string, string[]>;
}

const DEFAULT_SELECTOR_REGISTRY: QaSelectorRegistry = {
  fields: {
    Email: ["data-testid=login-email", "label=email", "role=textbox[name=/email/i]"],
    Password: ["data-testid=login-password", "label=password", "role=textbox[name=/password/i]"],
  },
  buttons: {
    Login: ["data-testid=login-submit", "role=button[name=/sign\\s*in|login/i]"],
  },
};

const normalizeLabel = (value: string): string => value.trim().toLowerCase();

const cloneSelectorRegistry = (input: QaSelectorRegistry): QaSelectorRegistry => ({
  fields: Object.fromEntries(Object.entries(input.fields).map(([key, value]) => [key, [...value]])),
  buttons: Object.fromEntries(Object.entries(input.buttons).map(([key, value]) => [key, [...value]])),
});

const resolveRegistryEntry = (map: Record<string, string[]>, label: string): string[] => {
  const direct = map[label];
  if (direct) {
    return [...direct];
  }
  const normalized = normalizeLabel(label);
  const entry = Object.entries(map).find(([key]) => normalizeLabel(key) === normalized);
  return entry ? [...entry[1]] : [];
};

export const getQaSelectorRegistry = (): QaSelectorRegistry => cloneSelectorRegistry(DEFAULT_SELECTOR_REGISTRY);

export const resolveQaFieldSelectors = (fieldLabel: string): string[] =>
  resolveRegistryEntry(DEFAULT_SELECTOR_REGISTRY.fields, fieldLabel);

export const resolveQaButtonSelectors = (buttonLabel: string): string[] =>
  resolveRegistryEntry(DEFAULT_SELECTOR_REGISTRY.buttons, buttonLabel);
