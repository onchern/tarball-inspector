# tarball-inspector

A small TypeScript utility for inspecting tar and tar.gz archives. It reads entry headers, reports paths with sizes and types, and groups repeated paths so packaging mistakes are easy to spot.

Run it with Node 22 and the built-in type stripper:

node --experimental-strip-types src/cli.ts bundle.tar.gz --dupes

The default listing prints path, size, and type. The --dupes flag prints duplicate paths with counts and total bytes; --json emits both lists. The parser handles plain tar and gzip streams but does not verify header checksums or extract file contents.

Tests use node:test:

node --experimental-strip-types --test tests/*.test.ts
