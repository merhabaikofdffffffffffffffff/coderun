export function uniqueFileName(requestedName, existingNames) {
  const existing = new Set(existingNames.map(name => name.toLocaleLowerCase("en-US")));
  if (!existing.has(requestedName.toLocaleLowerCase("en-US"))) return requestedName;

  const slash = requestedName.lastIndexOf("/");
  const directory = slash >= 0 ? requestedName.slice(0, slash + 1) : "";
  const filename = slash >= 0 ? requestedName.slice(slash + 1) : requestedName;
  const dot = filename.lastIndexOf(".");
  const hasExtension = dot > 0;
  const stem = hasExtension ? filename.slice(0, dot) : filename;
  const extension = hasExtension ? filename.slice(dot) : "";

  let number = 2;
  let candidate = "";
  do {
    candidate = `${directory}${stem} (${number})${extension}`;
    number++;
  } while (existing.has(candidate.toLocaleLowerCase("en-US")));

  return candidate;
}
