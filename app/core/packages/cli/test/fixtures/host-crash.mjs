// Preloaded with NODE_OPTIONS by the process-level tests: an unhandled rejection that happens in host
// code, outside any addon handler (REQ-EXEC-07). The command under test is still running when it fires.
setTimeout(() => {
  Promise.reject(new Error("segredo do host em /home/x"));
}, 50);
