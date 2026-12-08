# SwiftWasm feasibility (time-boxed)

**Could the Swift engines compile to WebAssembly? Yes in principle; not chosen.**

- The engines are plain structs importing only Foundation (`String(format:)` in 3 places, `trimmingCharacters`), and use `UInt128`/`Int128` (42 uses), which SwiftWasm supports from Swift 6. No UI types leak in.
- Not tried: this Mac has Swift 6.4 but no Swift SDK for WebAssembly installed (`swift sdk list` is empty) and no wasm runtime. Install is a download of a toolchain-matched SDK plus a wasm runtime check.
- Cost: a build step (Swift SDK in CI/Docker), a JS bridge (~100 lines) around keyDown/keyUp/lcd/Codable state, and 1–4 MB of Wasm (Foundation) unless trimmed. Upside: one engine, no drift.
- Why TypeScript anyway: no toolchain in the deploy image, tiny bundle (48 kB), debuggable in the browser, and the fixtures make drift detectable (all 3,204 pass). The cost was one 1,000-line port.
