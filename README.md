# image-upload

画像を受け取り、WebPに変換してローカルディスクに保存する小さなサーバーです。

```
POST /upload (multipart, field "file")
  → multer（メモリ上で受け取り、サイズ上限あり）
  → toWebp: バイト列から実際の形式を判定 → 画素数を検査 → EXIFの向きを反映 → 縮小 → WebPに変換（メタデータは削除）
  → uploads/<uuid>.webp に保存
  → 201 { url, width, height, bytes }
```

対応する入力形式: JPEG / PNG / GIF / WebP / AVIF / TIFF

- アニメーションGIFとアニメーションWebPは、アニメーションWebPとして保存します。ただし、EXIFの向き補正はかけません（sharp が複数フレームの回転に対応していないため）。
- 複数ページのTIFFやHEIFは、1ページ目だけを使います。
- **HEIC（iPhoneの写真の既定形式）は非対応です。** 同梱の libvips はHEVCを復号できません。HEIFのうち受け付けるのはAVIF（AV1）だけです。

## 使い方

```sh
npm install
npm start                    # http://localhost:3000
curl -F file=@photo.jpg localhost:3000/upload
npm test
```

## 設定（環境変数）

| 変数 | 既定値 | 内容 |
|---|---|---|
| `PORT` | 3000 | 待ち受けるポート |
| `UPLOAD_DIR` | `./uploads` | 保存先 |
| `MAX_FILE_BYTES` | 10485760 | アップロードの上限（超えると 413） |
| `MAX_INPUT_PIXELS` | 40000000 | デコードする画素数の上限（画像爆弾対策） |
| `MAX_DIMENSION` | 2560 | 出力の長辺の上限（拡大はしない。1〜16383の整数） |
| `WEBP_QUALITY` | 80 | WebPの画質（1〜100の整数） |

設定値は起動時に検査し、範囲外なら起動しません。

## エラー

- 400: multipart の本文が壊れている、ファイルがない、空のファイル、画像ではない、対応していない形式（HEICを含む）、画像が壊れている、画素数が上限を超えている（アニメーションは全フレームの合計）。返す文言は決まったもので、libvips の内部メッセージは返しません。原因はサーバーのログ（warn）に残ります。
- 413: ファイルサイズが上限を超えている
- 500: サーバー側の問題（保存の失敗など）。ログ（error）に記録し、クライアントには "Internal server error" だけを返します。
