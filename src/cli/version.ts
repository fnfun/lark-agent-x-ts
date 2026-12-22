import pkg from '../../package.json';

declare const BUILD_COMMIT: string | undefined;

/**
 * Set at build time via `--define BUILD_COMMIT=...`; when running from source, read from git on the
 * spot, or unknown if that fails.
 */
function commit(): string {
  if (typeof BUILD_COMMIT === 'string' && BUILD_COMMIT) return BUILD_COMMIT;
  const r = Bun.spawnSync(['git', '-C', import.meta.dir, 'rev-parse', 'HEAD'], {
    stdout: 'pipe',
    stderr: 'ignore',
  });
  return r.exitCode === 0 ? r.stdout.toString().trim() : 'unknown';
}

/** Output of `larkx-cli --version`: callers (e.g. niuma doctor) check the version by `commit=`. */
export const versionLine = (): string => `${pkg.name} ${pkg.version} commit=${commit()}`;
