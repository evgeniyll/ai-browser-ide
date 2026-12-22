# AI Browser IDE

Goal: an AI agent IDE that runs in the browser. The AI controls files, code, search, sorting, and web pages through a terminal and Chrome DevTools Protocol. It can change both interface and functional files. TypeScript is the main language for programs.

## Folders
- `src/browser` - Chrome DevTools Protocol control
- `src/fs` - safe file system access
- `src/search` - search and sorting
- `src/ui` - dynamic UI changes
- `src/ide` - code editor and run support

## Colab/Kaggle terminal bridge
Run `colab_server.py --tunnel` in a Colab/Kaggle cell. It prints `PUBLIC_URL` and `TOKEN`.
From your terminal run:
`python colab_client.py <PUBLIC_URL> <TOKEN> "command"`
or omit the command for interactive mode.