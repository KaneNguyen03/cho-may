#!/usr/bin/env bash
# usage: crop.sh <sx> <sy> <side> <quality> <out.jpg>   (coordinates in the 1920x2560 copy)
set -euo pipefail
probe="(async () => { const image = new Image(); image.src = '/b/source-1600.jpg'; await image.decode(); const canvas = Object.assign(document.createElement('canvas'), { width: 600, height: 600 }); const context = canvas.getContext('2d'); context.imageSmoothingQuality = 'high'; context.drawImage(image, $1, $2, $3, $3, 0, 0, 600, 600); return canvas.toDataURL('image/jpeg', $4) })()"
PROBE="$probe" node /tmp/cho-may-pr5/tools/capture.mjs 'http://127.0.0.1:3106/compare?left=x&right=source-1600.jpg&width=10' /tmp/cho-may-pr5/replace/ignore.png 400 300 viewport 1 vi | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const data=JSON.parse(s).probe;require('fs').writeFileSync(process.argv[1],Buffer.from(data.split(',')[1],'base64'))})" "$5"
file "$5" | cut -c1-120; ls -la "$5" | awk '{print $5, "bytes"}'
