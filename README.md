# Render Viewer 3D

TypeScript・Three.js・Viteによる、ブラウザ内で3Dプリミティブと外部3D / CADモデルを編集・確認するアプリです。保存・復元、Undo／Redo、画像・GLB出力、部品確認、圧縮glTF、アニメーション、照明・PBR画像編集を提供します。

[公開ページ](https://takayuki-minagawa.github.io/Render-Viewer-3D/)

## できること

- Box / Sphere / Cylinder / Cone / Plane / Torusの追加、名称・寸法・位置・回転・拡大率の編集、複製・削除。
- Scene Treeからの検索・絞り込み（プリミティブ・読込モデル・子部品）と3Dビューからの選択、TransformControls（ワールド／ローカル軸切替・スナップ）、OrbitControls、Grid／Axes切替。
- 共有マテリアルの作成・検索・割当・複製・個別化、使用中材質の削除防止、8種類のプリセット。
- ローカル画像によるbase color／normal／roughness／metalness／AOマップ、繰返し・オフセット・回転・端処理。
- `.rv3d`プロジェクト保存・復元とIndexedDB自動保存。元モデル、sidecar、材質画像、HDR環境も保存。
- Undo／Redo。数値・名称入力、slider、gizmoの連続操作をまとめ、Escで編集中の操作を取消。
- 画面サイズ・Full HD・4K・任意解像度のPNG出力と透明背景、標準mesh・材質・animationのGLB出力。
- 透視／正投影、正面・背面・左右・上下・斜めの標準視点、選択物／表示中の全モデルを画面に収めるFit。
- 単一軸の断面と切断面の色付け、複数の距離・角度・外形寸法と頂点スナップ。内部単位はm、表示はmm／cm／m。
- 名前付き視点、部品に付ける注記、計測結果を`.rv3d`に保存。
- ローカルglTF/GLBと現在シーンの診断、JSONレポート、数値データを整理したGLBコピーの出力。
- 読込モデルの子node選択、表示指定、隔離、子孫へ継承する材質上書き。
- 読込clipの選択、再生・一時停止・解除、シーク、速度変更。
- Ambient／Directional Lightの色・強度・位置、露出、ローカルRadiance RGBE `.hdr`環境の編集。
- Draw call・triangle・geometry／texture数・import時間の表示、描画倍率・影の切替。
- 日本語／English、ダーク／ライトテーマ、簡易マニュアル。

描画は変更時に要求をまとめて行い、静止中の連続描画を止めます。animation再生中は連続描画します。

## 保存・復元と操作履歴

画面上部の「プロジェクト保存」で`.rv3d`をダウンロードし、「開く」で復元します。形式はversion付きmanifestと元ファイルのバイナリをまとめたコンテナです。最大512 MiB、manifest最大16 MiB、内包ファイル最大4,096件・1件128 MiBです。SHA-256、容量、型、数値、ID、参照を検査し、未知のversionや不正な参照を拒否します。コンテナversion 1とSceneModelのschemaVersionは別管理です。

元モデルを保存済みのimport設定で再解析し、別のruntime領域へ準備してからシーンを切り替えます。正規化済みモデルの外側へ編集Transformを戻すため、単位・軸補正を二重適用しません。復元失敗時は元シーンを維持します。準備領域はモデル・画像・HDRの展開後推定量を合計512 MiBに制限します。これはコンテナ容量とは別の上限で、解析中の一時領域や退避中の旧シーンを含む総メモリ上限ではありません。将来のImporter変更によって再解析結果が変わる可能性はあり、manifestにImporter版を記録します。任意のThree.js instanceやObject URLをファイルへ保存する形式ではありません。

自動保存は変更が確定して約800 ms後にIndexedDBへまとめて書き込みます。次回起動時に自動では開かず、「自動保存から復元」を押して復元します。保存中・保存済み・失敗を表示します。ブラウザ保存は利用環境の容量制限やデータ消去の影響を受けるため、持ち出し・長期保管には明示的な`.rv3d`保存を使います。

ツールバーはファイル出力とブラウザ自動保存を別々に表示し、そのセッションでの最終完了時刻と出力ファイル名を確認できます。手動保存の直後も、自動保存は最新の編集内容を保存します。「ファイル出力」はダウンロードの開始を示し、OS側での保存完了を保証する表示ではありません。

履歴は最大50件、現在のシーンに加えて履歴だけが保持するassetとsnapshotの推定量256 MiBを目安に古い履歴を破棄します。現在のシーンに必要なassetはこの履歴削減で破棄しません。GPUの正確なbyte数を測った上限ではありません。削除済みのモデル・画像も履歴が参照する間は保持し、不要になると解放します。カメラ移動と選択はUndo対象外です。新しい編集はRedo履歴を破棄し、プロジェクトを開くと以前の履歴をリセットします。import・画像読込・復元の非同期処理中は編集を直列化します。

| ショートカット | 操作 |
| --- | --- |
| W / E / R | 移動／回転／拡大縮小 |
| Q | ギズモ座標系のワールド／ローカル切替 |
| Shift（長押し） | 移動・回転・拡大縮小スナップ（0.25m / 15° / 0.1）を一時切替 |
| F / Shift + F | 選択物をFit（未選択時は全体）／全体をFit |
| Ctrl/Cmd + D | プリミティブを複製 |
| Delete / Backspace | 選択したオブジェクトを削除 |
| Ctrl/Cmd + Z | Undo |
| Ctrl/Cmd + Shift + Z、Ctrl/Cmd + Y | Redo |
| Ctrl/Cmd + S | プロジェクト保存 |
| Esc | 連続入力・gizmo編集・ツリー検索を取消 |

入力欄ではブラウザの文字編集ショートカットを優先します。

## 外部3D / CADデータの読み込み

ImportボタンまたはViewportへのドラッグ＆ドロップを使います。sidecarは本体と同時に選択してください。単位、座標系、中央寄せ、接地、STEP tessellation品質を指定できます。

モデル・プロジェクトの読込中は、経過時間と「読み込みを取り消す」を独立したダイアログに表示します。取消やSTEP Workerの異常時は旧シーンと履歴を維持し、再試行できます。STEPには初期化30秒、解析処理ごとに120秒、後処理5秒の上限があり、応答が止まった場合も操作可能な状態へ戻ります。

| 形式 | 拡張子 | 状態・主な扱い |
| --- | --- | --- |
| glTF / GLB | `.gltf`, `.glb` | 階層、mesh、標準材質、animation。Draco／Meshopt圧縮、KTX2／Basis textureに対応。 |
| Wavefront OBJ | `.obj` | 同時選択したMTL・画像を相対パスで解決。MTLはPhong系材質で、Custom PBR変換は近似。 |
| STL | `.stl` | Geometryと既定のlight gray材質。1 MiB以上は利用可能な環境でWorker解析。 |
| PLY | `.ply` | Stable。mesh／point cloudとvertex color。 |
| FBX | `.fbx` | Experimental。階層、材質、animation、ローカルtexture、宣言単位と軸を正規化。 |
| COLLADA | `.dae` | Experimental。階層、材質、animation、ローカルsidecar。unitとY_UP／Z_UPを正規化。 |
| 3MF | `.3mf` | Experimental。単一root model partのunit、mesh、材質。multi-part・texture resourceは未対応。 |
| STEP / STP | `.step`, `.stp` | Experimental。Open CASCADE WASMをWorkerで実行し、B-Repを三角形化。assembly階層・名称・部品色・配置を保持。 |

アプリ内部はmeter／Y-upです。AutoはglTFをmeter／Y-up、STEPは宣言単位をカーネルで正規化し、FBX・DAE・3MFでは対応する宣言値を使います。不明なOBJ／STL／PLYの単位・軸はmeter／Y-upと仮定して警告します。編集用rootへの正規化は一度だけ適用します。

rootの名称・Transform・表示・削除と、子nodeの選択・表示・隔離・材質変更を分けています。子nodeのlocal Transform編集は提供しません。子node IDは元階層の子indexパスです。親の材質指定は子孫へ適用され、より具体的な子の指定が優先します。指定解除で親／rootのImported・Custom材質へ戻り、表示指定解除で元の表示状態へ戻ります。Points／LineはPBR材質上書き対象外です。

[Importer設計・形式別上限](./docs/CAD_IMPORT_ARCHITECTURE.md)

## 出力・計測の範囲

「ビュー・出力」の「選択をFit」は選択rootの表示部分を、「全体をFit」は表示中の全モデルを画面に収めます。隔離した部品、材質の表示指定、index・drawRangeを反映し、非表示の部品や未使用頂点を除外します。meshの現在の変形、点群・線のモーフにも対応します。同じ形状を多数配置したモデルでは、計算量を抑えるため各配置を包含する境界箱を使い、構図に余白が増える場合があります。Grid・Axes・編集補助は対象外です。断面で切り取った形状そのものの境界や、画面外・他の面の背後にある部分の除外は行いません。表示対象がない場合はカメラを維持します。

PNGは画面サイズ、1920×1080、3840×2160、任意サイズを選べます。一辺4096 px・16 MPとGPU上限の小さい方が上限です。縦横比固定、現在の背景／透明、補助表示の有無を選びます。構図は縦方向の画角を保ち、横幅を出力比率に合わせます。HDR照明を維持して出力時点の静止画を作り、注記・寸法のDOMラベルは合成しません。

GLBは表示対象のobject・mesh・標準材質・animationを出力し、編集補助表示・断面capを除外します。「glTF診断・軽量化」では選択したglTFとsidecar、または現在シーンのGLBをブラウザ内のWorkerで診断できます。診断入力は1件64 MiB・合計128 MiB・256ファイル、レポートは1,000件、Worker処理は30秒まで。未検証の拡張も表示します。軽量化は自己完結GLBの重複・未使用の数値データを整理し、名前・階層・材質・animationを保持します。元sceneを変更せず、容量が減らない場合は元のGLBを返します。形状簡略化・texture再圧縮、未知／圧縮拡張を含むGLBの変換は対象外です。

断面の色付けは閉じた不透明な静的mesh（1mesh 20万triangle以下）を対象とする表示補助です。開いた形状、半透明、skin／morph等は対象外として件数を表示します。capは選択・計測・GLB出力の対象になりません。断面capとその色は名前付き視点に含められます。

Sceneパネルの「レビュー・計測」から、視点の登録・更新・呼出し・削除、注記の登録・再取付、複数の距離・3点角度・選択部品の外形寸法を利用できます。スナップは選んだ三角形の可視頂点から12px以内を対象にします。外形寸法はワールド軸に沿ったAABBなので回転すると値も変わります。距離・角度は現在のworld transformで再計算します。いずれも三角形化した形状の近似計測で、B-Repの厳密寸法・CAD公差判定には対応しません。

視点・注記・計測は各200件、名称120文字、注記本文1,000文字までです。注記は静的meshに取り付け、削除・geometry変更等で参照が失われると「参照未解決」と表示します。削除はUndo、注記は再取付で復旧できます。登録・編集・削除はUndo対象です。視点呼出しのカメラ移動と断面設定はUndo対象外、表示・隔離の変更はUndo対象です。Scene schema 3を使い、旧schema 1／2から移行します。旧STEP projectのflatten構造は復元時に維持します。

従来の一時的な2点計測、現在の断面・再生位置・描画倍率は作業中の設定です。後から戻したい断面は名前付き視点に、残したい計測はレビュー・計測に登録してください。プリミティブの編集パラメータや全アプリ設定を戻す用途には`.rv3d`を使用します。

## POV-Ray概念と材質画像

POV-Ray本体は組み込んでおらず、SDLの入出力やピクセル互換を提供しません。WebGLの`preview`とPOV-Ray概念を保持する`pov`は別プロファイルで、自動変換・同期しません。「保存のみ」はViewportに効果を描かないという分類です。値はSceneModelと`.rv3d`には保持できます。

PNG／JPEG／WebPの画像マップは1ファイル16 MiB、一辺4096 px、約16 MP、画像storeの推定常駐量256 MiBが上限です。base colorはsRGB、normal／roughness／metalness／AOは数値データとして扱います。UVのないmeshでは画像を使わずscalar／base colorへフォールバックします。normalマップは接線空間、roughnessはG、metalnessはB、AOはRチャンネルを使います。bump map、SVG、アニメーション画像、POV-Ray image projectionは未対応です。ローカルHDRはRadiance RGBEのみ、32 MiB・一辺8192 px・8 MPまでです。

[POV-Ray材料概念の対応範囲](./docs/POVRAY_MATERIAL_COVERAGE.md)

## 現在の制限

- STEPは三角形化された表示モデルです。CAD topologyやB-Repの編集情報を保存しません。元材質の全属性の互換を保証しません。
- 3MFのmulti-part・texture resource、DAEのX_UP、3DM／IGES／BREP／IFC／DXFは未対応です。
- GLB／glTF、FBX、DAE、OBJ、STL、PLYは入力合計32 MiBまで。STEPは入力128 MiB・出力200万頂点／triangleまで。展開・geometry・画像には別の上限があります。
- 解析後の上限検査だけでは解析中のピークメモリを保証しません。全形式のWorker化、streaming import、LOD、mesh簡略化、BVH、複数clipの同時再生は実装していません。
- GPU統計はrenderer.infoの件数です。正確なGPU容量やモデルの軽量化効果を示す測定値ではありません。
- procedural pattern、積層texture、media、caustics、subsurface、厳密なray tracing等のPOV-Ray効果はWebGLでは再現しません。
- WebKit自動試験は実機Safariの互換保証ではありません。対象端末のGPU・WASM対応は別途確認してください。

## プライバシー

選択したモデル、MTL・buffer・画像sidecar、材質画像、HDRはブラウザ内で処理し、アプリから外部サーバーへアップロードしません。`.rv3d`とIndexedDBは元ファイルのbytesを含みます。`localStorage`は言語・テーマに使用します。

HTTP(S)等の外部model resource URIを拒否し、ローカルファイルとして選択した参照を解決します。decoder／transcoder／WASMはPagesのbase配下に同梱し、外部CDN・API・Analyticsを使用しません。利用者が公式資料リンクを開いた場合はそのサイトへアクセスします。

## ローカル実行・検証

Node.js 22以上が必要です。

```bash
npm ci
npm run dev
```

Viteの`/Render-Viewer-3D/`を開きます。インストール済みThree.jsが参照するdecoder／transcoder資産をViteがPagesのbase配下へ出力します。GLTFLoaderとdecoder JSは必要時に遅延読込し、外部CDNや追加の手動コピーは使いません。

```bash
npm test
npm run typecheck
npm run build
npm run preview
```

`npm test`は`scripts/test.mjs`が`tests/*.test.mjs`を自動検出します。モデル・履歴・保存形式・UI cache・材質・Importer・resource解放等を検証し、`npm run build`は型検査後に`dist/`を生成します。

実ブラウザの検証は任意の開発用コマンドとして実行できます。ブラウザのダウンロードとローカルserver起動が必要です。

```bash
npx playwright install chromium firefox webkit
npm run test:e2e
# 1種類だけの場合
npm run test:e2e -- --project=chromium
```

STEPではWASM SIMD、tail calls、WASM exception handlingが必要です。上流`occt-wasm` 4.3.1のkernel読込確認の最小版はChrome／Edge 114、Safari 17.2、Firefox 121です。この版情報は本アプリの全機能・全端末保証を意味しません。

[実装・検証マトリクス](./docs/IMPLEMENTATION_VALIDATION.md)／[追加機能と検証・採否記録](./docs/ADDITIONAL_FEATURES.md)

## デプロイ

GitHub ActionsはGitHub Pagesの公開専用です。テスト・レビュー・ベンチマークはローカルで実行し、検証用workflowは設置しません。PR作成・更新やpushではActionsを起動しません。検証・merge後に`Deploy to GitHub Pages`を`main`に対して手動実行します。公開workflowは配布に必要なinstall・buildとartifactの公開だけを行います。

## 構成

```text
src/
├─ asset-tools/  # glTF診断・軽量化Worker、local-only resolver接続
├─ app/          # Store、履歴、project形式、復元、自動保存、import・画像制御
├─ importers/    # Registry、形式別解析、preflight、decoder、Worker、正規化
├─ model/        # JSON化できるSceneModel、material、root/node編集コマンド
├─ three/        # 描画要求、scene adapter、asset所有、animation、export、環境
├─ ui/           # shell、dialog、tree、inspector、material list/detail、各tools
├─ main.ts
└─ styles.css
```

SceneModelを正本とし、Immerの構造共有とdeep freezeで不変Snapshotを公開します。Three.js resourceはruntime storeが別に所有し、現在のシーン・履歴・進行中処理の参照に応じて保持・解放します。元ファイルはproject asset領域が保持し、保存時にdescriptorとbytesをまとめます。

## POV-Rayとの関係

本プロジェクトは独立した非公式プロジェクトであり、Persistence of Vision Raytracer Pty. Ltd.
またはPOV-Ray開発チームとの提携・承認関係はありません。POV-Rayの名称は材料概念と
用語の参照のために使用しています。

POV-Ray、Persistence of Vision Ray Tracer、およびPOV-Teamは
Persistence of Vision Raytracer Pty. Ltd.の商標です。

## ライセンス

本リポジトリ固有のソースコードには、現時点でオープンソースライセンスを設定していません。
Publicリポジトリとして閲覧できますが、オープンソースとしての利用許諾を示すものではありません。

利用ライブラリのライセンスは [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md) を参照してください。
GitHub Pagesの配布物には、実行時に使用するThree.js、Three.js addon内のfflate、
occt-wasm、Comlink、およびOpen CASCADE WebAssemblyの通知を
`THIRD_PARTY_LICENSES.txt`として同梱し、LGPL-2.1全文を
`licenses/LGPL-2.1.txt`、OCCT例外全文を`licenses/OCCT-exception-1.0.txt`として配布します。
