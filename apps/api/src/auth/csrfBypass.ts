type CsrfBypassRequest = {
  header: (name: string) => string | string[] | undefined;
};

export const canBypassCsrf = (
  request: CsrfBypassRequest,
  csrfBypassTokens: readonly string[],
): boolean => {
  if (csrfBypassTokens.length === 0) {
    return false;
  }

  const headerValue = request.header("x-csrf-bypass-token");
  const presented = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  if (!presented) {
    return false;
  }

  return csrfBypassTokens.includes(presented);
};
