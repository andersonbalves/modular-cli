type Shell = "bash" | "zsh" | "fish";
const start = "# >>> modular-cli >>>";
const end = "# <<< modular-cli <<<";

export function renderProfileBlock(shell: Shell, bin: string): string {
  const path =
    shell === "fish"
      ? `'${bin.replaceAll("\\", "\\\\").replaceAll("'", "\\'")}'`
      : `'${bin.replaceAll("'", `'\\''`)}'`;
  const command = shell === "fish" ? `fish_add_path ${path}` : `export PATH=${path}:"$PATH"`;
  return `${start}\n${command}\n${end}\n`;
}

export function addProfileBlock(content: string, shell: Shell, bin: string): string {
  if (content.includes(start)) return content;
  return `${renderProfileBlock(shell, bin)}${content}`;
}

export function removeProfileBlock(content: string): string {
  const begin = content.indexOf(start);
  if (begin < 0) return content;
  const finish = content.indexOf(end, begin + start.length);
  if (finish < 0) return content;
  let after = finish + end.length;
  if (content[after] === "\r" && content[after + 1] === "\n") after += 2;
  else if (content[after] === "\n") after += 1;
  return content.slice(0, begin) + content.slice(after);
}

export function windowsPathCommand(bin: string, operation: "add" | "remove"): string {
  const path = bin.replaceAll("'", "''");
  const action =
    operation === "add"
      ? "if ($parts -inotcontains $bin) { $parts += $bin }"
      : "$parts = @($parts | Where-Object { $_ -ine $bin })";
  return `$bin = '${path}'; $existing = [Environment]::GetEnvironmentVariable('Path', 'User'); $parts = if ($null -eq $existing -or $existing -eq '') { @() } else { @($existing -split ';') }; ${action}; [Environment]::SetEnvironmentVariable('Path', ($parts -join ';'), 'User')`;
}
