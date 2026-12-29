# Tech stack

| Part | Tool | Why |
| --- | --- | --- |
| Server | Node.js with TypeScript | Runs directly, with no build step |
| 3D office | Three.js | Real 3D in the browser |
| People and rooms | Shapes made in code | No model files to download, so it loads fast |
| AI on this computer | Ollama, `qwen2.5:3b` | Free and private |
| AI in the cloud (optional) | Claude API | Better quality, paid |
| Voice | The browser's own speech tools | Free, nothing to install |
| Reading PDFs | unpdf | Gets the text out |
| Making PDFs | PDFKit | Builds the news report |
| QR codes | qrcode | One for each story |
| News feeds | fast-xml-parser | Reads RSS and Atom |
| Email | Nodemailer | Sends the report |
| Storage | Plain files in `data/` | Simple, no database |
