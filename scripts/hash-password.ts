/**
 * Prints a bcrypt hash for EDITOR_PASSWORD_HASH or VIEWER_PASSWORD_HASH.
 *
 *   npm run hash-password            (asks for the password, without showing it)
 *   npm run hash-password -- "pw"    (takes it as an argument; ends up in shell history)
 */
import bcrypt from "bcryptjs";
import { createInterface } from "node:readline";

async function promptHidden(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
  let asked = false;
  out._writeToOutput = (s: string) => {
    if (!asked) {
      out.output.write(s);
      asked = true;
    }
  };
  return new Promise((resolve) =>
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    }),
  );
}

async function main() {
  const password = process.argv[2] ?? (await promptHidden("Password to hash: "));
  if (!password || password.length < 8) {
    console.error("Use at least 8 characters.");
    process.exit(1);
  }
  const hash = await bcrypt.hash(password, 12);
  console.log("\nFor Vercel (Settings → Environment Variables), paste exactly:\n");
  console.log(hash);
  console.log("\nFor .env.local, wrap it in single quotes and escape each $ so it is not expanded:\n");
  console.log(`'${hash.replace(/\$/g, "\\$")}'`);
  console.log("");
}

main();
