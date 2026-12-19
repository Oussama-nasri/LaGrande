// The Alpha sign and the version, on the logo and at the table.
// The number comes from package.json, so it is changed there and nowhere else.
import { version } from "../../package.json";

export const STAGE = "Alpha";

/** Latin letters in every language, like the logo. */
export function Release({ className }: { className: string }) {
  return (
    <span className={`release ${className}`} dir="ltr">
      <b>{STAGE}</b> <span>v{version}</span>
    </span>
  );
}
