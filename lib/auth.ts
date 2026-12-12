export function usernameToAuthEmail(username: string) {
  const normalized = username.trim().toLowerCase();

  if (!/^[a-z0-9._-]{3,40}$/.test(normalized)) {
    throw new Error(
      "Username must be 3–40 characters and use only letters, numbers, dots, underscores, or hyphens.",
    );
  }

  return `${normalized}@pos.proactive.local`;
}
