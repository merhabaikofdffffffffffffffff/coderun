export function resolveProjectPath(directory, reference, projectRoot = "") {
  if (/^(?:[a-z]+:|\/\/|#)/i.test(reference)) return undefined;

  let pathname;
  try {
    pathname = decodeURIComponent(reference.split(/[?#]/, 1)[0]);
  } catch {
    return undefined;
  }

  const rootParts = projectRoot ? [projectRoot] : [];
  const parts = pathname.startsWith("/")
    ? [...rootParts]
    : directory.split("/").filter(Boolean);

  for (const part of pathname.replace(/^\/+/, "").split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (parts.length > rootParts.length || !projectRoot) parts.pop();
    } else {
      parts.push(part);
    }
  }

  return parts.join("/");
}
