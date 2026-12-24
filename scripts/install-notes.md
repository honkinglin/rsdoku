### Install

| System | File |
| --- | --- |
| macOS, Apple silicon | `aarch64-apple-darwin.tar.gz` |
| macOS, Intel | `x86_64-apple-darwin.tar.gz` |
| Linux, x86-64 | `x86_64-unknown-linux-musl.tar.gz` |
| Linux, ARM64 | `aarch64-unknown-linux-musl.tar.gz` |
| Windows, x86-64 | `x86_64-pc-windows-msvc.zip` |

Unpack the file and run `rsdoku` in a terminal. The programs are not signed, so
macOS and Windows may refuse to open them at first. On macOS, run
`xattr -d com.apple.quarantine rsdoku` in the unpacked folder. On Windows,
choose "More info", then "Run anyway".

Or [play in the browser](https://honkinglin.github.io/rsdoku/).
