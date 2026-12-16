// Preloaded with --import: any network connection fails the run.
import net from "node:net";

const refuse = () => {
  process.stderr.write("FORBIDDEN: network\n");
  process.exit(99);
};
net.Socket.prototype.connect = refuse;
globalThis.fetch = refuse;
