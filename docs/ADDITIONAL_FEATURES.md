# 追加機能と検証・採否記録

2026-09-22。既存のモデル表示、保存・履歴、インポート機能を拡張した記録です。使い方と制限は[README](../README.md#出力計測の範囲)を参照してください。

## 2026-12-19 品質改善・リファクタリングと操作性強化

既存のStore・モデル・描画・UI分離および`.rv3d`保存形式を維持したまま、以下の安定性改善・リファクタリングおよび追加機能を実装しました。

- **カメラ復元・投影切替の距離制約整合** (`src/three/camera-constraints.ts`, `scene-adapter.ts`)：保存座標・名前付き視点復元や透視／正投影切替の前に、カメラ距離を余裕を持って包含するよう`OrbitControls`の`minDistance`／`maxDistance`を調整し、10mm〜100m規模のモデルで距離がクランプされる不具合を修正。
- **STEP Worker異常検知・タイムアウト・操作取消** (`src/importers/worker-lifecycle.ts`, `STEPImporter.ts`, `src/ui/project-operation.ts`)：`error`/`messageerror`監視、段階別上限（初期化30秒／解析120秒／後処理5秒）、および編集領域の`inert`から独立した取消ダイアログを追加し、異常・取消時の資産解放と履歴維持を保証。
- **読込アセットのメモリ概算精緻化** (`src/three/imported-asset-store.ts`)：CPUのbacking bufferとGPUのattribute割当を分離し、`morphAttributes`および`InstancedMesh`の`instanceMatrix`／`instanceColor`も保守的に集計。
- **ファイル出力とブラウザ自動保存の状態分離** (`src/app/project-controller.ts`, `src/ui/project-toolbar.ts`)：手動`.rv3d`出力とIndexedDB自動保存のrevision・完了時刻・ファイル名表示を分離。
- **数値入力の確定・正規化同期** (`src/ui/committed-number-input.ts`, `appearance-tools.ts`, `material-map-tools.ts`, `viewport-tools.ts`)：空欄・不正値を`0`へ暗黙変換せず元のモデル値へ戻し、クランプ結果を表示へ反映。
- **材質使用数の統一と検索・ツリーDOM再利用** (`src/ui/scene-tree-view.ts`, `scene-editor-view.ts`, `material-detail-view.ts`, `material-library-view-base.ts`)：インスペクターとライブラリで共通の`getMaterialUsageCount`を使用。詳細タブの概念検索で入力ノードを保持し、ツリー行はIDで再利用してフォーカスを維持。
- **シーンツリー検索・絞り込み** (`src/ui/scene-tree-view.ts`, `app-shell-template.ts`)：プリミティブ、読込モデル、および子部品を名称で検索。一致した子部品の祖先パスを保持して表示し、入力フォーカスや部品選択状態、IME入力を崩さずに絞り込みとクリア（×／Esc）が可能。
- **TransformControls座標系切替（World／Local）・スナップ・Fitショートカット** (`src/app/editor-store.ts`, `src/three/scene-interaction-adapter.ts`, `src/ui/primitive-inspector.ts`, `src/ui/shortcut-controller.ts`)：一時的な操作状態として`EditorStore`に`transformSpace`／`transformSnap`を配置（Undo履歴を汚さず、確定したTransform変更のみ履歴化）。`Q`でワールド／ローカル軸切替、スナップボタンまたは`Shift`長押しで0.25m／15°／0.1スナップを一時切替、`F`で選択物Fit（未選択時は全体）、`Shift+F`で全体Fitを実行。

調査に用いた一次資料：

- [Three.js OrbitControls r185](https://github.com/mrdoob/three.js/blob/r185/examples/jsm/controls/OrbitControls.js)／[TransformControls r185](https://threejs.org/docs/pages/TransformControls.html)：距離制約、`setSpace`、`setTranslationSnap`／`setRotationSnap`／`setScaleSnap`と`Shift`切替パターンの確認。
- [WebGLAttributes / WebGLMorphtargets (r185)](https://github.com/mrdoob/three.js/blob/r185/src/renderers/webgl/WebGLAttributes.js)：GPUバッファとmorph target textureの割当単位。
- [Comlink v4.4.2](https://github.com/GoogleChromeLabs/comlink/blob/v4.4.2/src/comlink.ts)／[MDN Worker error & terminate](https://developer.mozilla.org/en-US/docs/Web/API/Worker/error_event)：RPC外のWorker異常監視とlistener解放。
- [MDN inert](https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/inert)／[WAI-ARIA APG keyboard interface](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/)：取消操作領域の分離とツリー更新時のフォーカス維持。

### PRレビューと最終検証

[PR #11](https://github.com/Takayuki-Minagawa/Render-Viewer-3D/pull/11)の作成後、Core／Three.js 担当と UI／アクセシビリティ担当の2名のサブエージェントが独立レビューを実施しました。初回レビューで挙がった計14件（検索時の部品選択ハイライト不整合、IME変換中Esc誤爆、ツリーキャッシュのimport単位キー化、PNG縦横比ロック時の数値オーバーフロー防止、座標系ボタンの動的`aria-label`、ドラッグ中`setTransformSpace`の安全な確定、Shiftスナップのcapture対称性・入力中抑止・`pointerdown`/`contextmenu`整合、自動保存中断時の状態復帰と復元時の冗長書込・偽`beforeunload`抑止、`recover()`排他化、`role="status"`更新頻度の分離、クロスレルム`AbortError`判定、キーリピート抑止等）をすべてメインエージェントが修正し、回帰テストを追加のうえ両レビュアーが再確認して`APPROVE`（未解決指摘0件）を得ました。

検証対象のコードcommitは`84dc107`。以後の変更は本検証記録の追記のみです。Node.js 22.18.0、macOS arm64、Chromium 153.0.8010.12／Firefox 155.0／WebKit 26.6で実行しました。

| 検証 | 結果 |
| --- | --- |
| `npm test` | 423件成功、失敗・skipなし |
| `npm run build` | 型検査・配布build成功。既存のbundleサイズ・Node SDK externalization警告あり |
| `npm run test:e2e` | 3ブラウザ合計147件成功、失敗・skipなし |
| `RV3D_PREVIEW=1 npx playwright test tests/e2e/production.spec.ts tests/e2e/duplication.spec.ts tests/e2e/viewer-enhancements.spec.ts --grep "published\|copies\|scene tree search"` | Pages base pathの配布buildで3ブラウザ合計12件成功 |
| PR運用 | ローカルで検証・独立レビュー。Pages以外のActionsは実行0件、一時作業ファイルは削除 |

## 2026-09-30 点検と追加改善

Store・モデル・描画・UIの分離は維持し、以下の限定的な修正・共通化を採用しました。

- オブジェクト／材質の複製と材質の個別化：Immer draftを直接`structuredClone`へ渡すと`DataCloneError`になる不具合を修正。`current()`で同じ更新処理内の変更を含むsnapshotを得てから独立したコピーを作ります。実際のSceneStore・Undo／Redo経由で回帰試験を行います。
- カメラFit：非表示node・非表示material group・未使用頂点を除いた描画範囲を計算。「全体をFit」を追加し、計測とFitの描画範囲選択を共通化しました。透視／正投影、現在のskin／morph姿勢、instance、点群・線のmorphを対象とし、断面の切断形状そのものは計算しません。
- 追加候補のworld／local操作・スナップは、操作設定と履歴の設計を別途必要とするため保留。BVHは既存の測定で採用基準未達であり、今回の問題にも不要なので依存を追加しません。

調査に用いた一次資料：

- [Immer current](https://immerjs.github.io/immer/current/)：draftの現在値をproxyを含まないsnapshotにするAPI。
- [Three.js Box3](https://threejs.org/docs/pages/Box3.html)／[採用版r185のBox3実装](https://github.com/mrdoob/three.js/blob/r185/src/math/Box3.js)：標準の階層境界計算は表示対象の範囲選択と異なるため、アプリ側で対象を絞ります。
- [TransformControls](https://threejs.org/docs/pages/TransformControls.html)／[r185公式サンプル](https://github.com/mrdoob/three.js/blob/r185/examples/misc_controls_transform.html)：座標系切替・スナップの候補確認。
- [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh)：高速化候補の再確認。下記測定の採否を維持。

### PRレビューと最終検証

[PR #10](https://github.com/Takayuki-Minagawa/Render-Viewer-3D/pull/10)の作成後、担当を分けた3名のサブエージェントが独立レビューしました。点群・線のmorph未反映と、instance数×頂点数の再走査を指摘し、メインエージェントが修正、指摘したレビュアーが再確認しました。未解決の指摘はありません。

instanceでは共有の描画範囲とmorph属性の境界を一度求め、配置ごとに符号付きweightを反映した包含境界へ変換します。正確な頂点ごとのAABBより余白が増える場合がありますが、頂点数と配置数の積に比例する再走査を避けます。60,000頂点×500配置の独立測定は約327 msから約2.48 msへ改善しました（同一形状の比較。全端末・全モデルの保証ではありません）。相対／絶対morph、負のweight、回転・非一様scaleを含む300ケース・2,700頂点の包含確認も行いました。回帰試験は処理時間の閾値に依存せず、頂点属性の再読出し回数と包含性を検査します。

検証対象のコードcommitは`233c5c8c59399828b7441f4ae3c1637f067ce71b`。以後の変更は検証記録と完了済み計画の整理のみです。Node.js 22.18.0、macOS arm64、Chromium 153.0.8010.12／Firefox 155.0／WebKit 26.6で実行しました。

| 検証 | 結果 |
| --- | --- |
| `npm test` | 347件成功、失敗・skipなし |
| `npm run build` | 型検査・配布build成功。既存のbundleサイズ・Node SDK externalization警告あり |
| `npm run test:e2e` | 3ブラウザ合計99件成功、失敗・skipなし |
| `RV3D_PREVIEW=1 npm run test:e2e -- tests/e2e/production.spec.ts tests/e2e/duplication.spec.ts` | Pages base pathの配布buildで3ブラウザ合計12件成功 |
| PR運用 | ローカルで検証・レビュー。Pages以外のActionsは使用せず、一時作業計画は削除 |

以下の実装・検証記録は2026-09-22の変更時点のものです。

## 実装範囲

| 対象 | 結果 |
| --- | --- |
| W0：運用 | 検証workflowを削除。GitHub Actionsは手動のPages公開のみ。独立のテストjobやPR/push起動を設置しない |
| W1／F1：PNG | 任意解像度・Full HD・4K・透過背景・縦横比固定。alpha対応rendererの出力bufferを同期captureし、画面と同じtone mapping・blend順序を維持。描画設定を復元 |
| W2／F2：レビュー | 複数視点、camera／clip／cap／表示／隔離、静的mesh上の注記、再取付、Undo、project／autosaveへの保存。schema 1／2→3移行 |
| W3／F6：glTF診断 | Khronos Validatorを遅延Workerで実行。選択済みローカルresourceだけを解決。JSONレポート、件数／容量／時間制限、取消 |
| W4／F3：計測 | 複数距離・3点角度・world AABB、頂点スナップ、名称／単位／削除、project／Undo。表示位置と値は現在のtransformから算出 |
| W5／F4：STEP | 固定occt-wasm 4.3.1のXCAF→GLB経路で階層・部品名・色・複数配置を保持。旧flatten保存形式を識別して復元 |
| W6／F5：cap | 単一平面のstencil表示。閉じた不透明meshに限定し、PNGにも反映。cap自身を選択・計測・GLBに含めない |
| W7／F7：BVH | 採用条件未達のため未導入。下記の端末・fixtureでは通常raycastのp95が50 ms以内。再測定用scriptを保存 |
| W8／F8：GLB整理 | accessorの重複・未使用データ整理を採用。名前・階層・材質・animationを保持する範囲に限定。削減しなければ元出力を返す |

形状簡略化・texture再圧縮は今回は提供しません。F8は可逆な数値データ整理だけで複数fixtureの削減効果が確認でき、非可逆処理の追加を要しなかったためです。BVHと同じく、未導入の機能を実装済みとして扱いません。

## 設計と制限

- 注記・距離・角度はroot ID／node ID／local座標／geometry fingerprintを保存し、runtime asset IDを参照キーにしません。参照切れは非表示・未解決とし、Undoや注記の再取付で復旧します。
- 静的surfaceの計測でありskin／morph・animation surface追従は対象外です。外形寸法はworld AABBです。
- capは閉じたmeshの検査を通る形状だけに適用し、検査費用を抑えるため1mesh 20万triangleまで。CADの切断geometryは生成しません。
- PNGは最大4096×4096。GPUのtexture／renderbuffer上限も検査します。描画buffer・depth/stencil・MSAA・PNG encodingの作業領域が必要で、上限での実機GPU動作を一律保証するものではありません。出力cameraはrendererごとに投影別で再利用し、ガラス材質の内部textureが出力ごとに蓄積しないようにします。
- glTF診断と整理は新規Workerを処理ごとに作り、取消・30秒timeout・完了時に終了します。入力のbyte列を元sceneと分離し、外部URIは取得しません。
- 過去の[実装・検証記録](./IMPLEMENTATION_VALIDATION.md)にあるCI運用は当時の履歴です。現在はPages公開以外のGitHub Actionsを使用しません。

PNGは当初の「linear render target＋出力postprocess」案から変更しました。半透明の重なりとtoneMapped無効の補助表示で画面との色差が確認されたためです。renderer生成時からalphaを有効にし、出力用cameraと指定解像度で通常と同じ描画経路を使います。`toBlob`が同期取得するbitmapを利用し、encodingの完了を待たずに画面サイズ・pixel ratio・背景・補助表示を復元します。

## 選択処理の測定とBVH採否

端末：Apple M4 Max、macOS Darwin 25.6.0 arm64、Three.js r185。fixtureは `SphereGeometry(1, 1024, 512)`、1,046,528 triangles、indexed、DoubleSide。20回warm-up後、周囲の異なる視点から中心へ100rayを発射し、全交点を取得しました。clip時の可視判定を維持するため、比較対象は最初の交点だけを返す方式ではありません。

| 実行環境 | 中央値 | p95 | 最大 |
| --- | ---: | ---: | ---: |
| Node.js v22.18.0 | 36.60 ms | 37.53 ms | 38.02 ms |
| Chromium 153.0.8010.12 | 28.70 ms | 29.60 ms | 31.50 ms |

採用基準の「通常raycast p95 > 50 ms」を超えなかったためBVHは導入しません。速度が遅い端末や別の実データで問題が出れば再評価します。この測定はFPS、click-to-display、GPUメモリ、全モデルの速度保証ではありません。

```bash
node scripts/benchmark-raycast.mjs
# ローカル開発serverを4173で起動してから
node scripts/benchmark-raycast-browser.mjs
node scripts/benchmark-gltf-tools.mjs
```

## 一次資料

- [Three.js renderer](https://threejs.org/docs/pages/WebGLRenderer.html)／[r185 stencil sample](https://github.com/mrdoob/three.js/blob/r185/examples/webgl_clipping_stencil.html)：PNG出力とcapのAPI・描画方式。
- [model-viewer annotations](https://modelviewer.dev/examples/annotations)：モデル上の注記・寸法表示の設計参考。runtime依存としては未導入。
- [occt-wasm v4.3.1](https://github.com/andymai/occt-wasm/releases/tag/v4.3.1)：固定版のXCAF／GLB出力を利用。上流mainの新APIを前提にしない。
- [Khronos glTF Validator](https://github.com/KhronosGroup/glTF-Validator)／[glTF Transform](https://github.com/donmccurdy/glTF-Transform)：診断とデータ整理。採用版・ライセンスはlockfileと[第三者通知](../THIRD_PARTY_LICENSES.md)に固定。
- [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh)：性能候補として評価。今回は依存を追加していない。
- [GitHub Pages workflow](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)：許可された公開用途だけに使用。

## PR後の独立レビュー

[PR #9](https://github.com/Takayuki-Minagawa/Render-Viewer-3D/pull/9)の作成後に3名のサブエージェントが担当外の差分をレビューしました。メインエージェントが指摘を修正し、再現試験とレビュアーの再確認を行いました。GitHub Actionsによるレビューやテストは使用していません。

| 指摘 | 修正・再確認 |
| --- | --- |
| ガラス材質でPNG出力ごとに内部textureが増加 | rendererごとに投影別cameraを再利用。連続出力と投影切替で資源数が一定 |
| transmission材質が不透明capの対象になる | 透過を含む材質を対象外にし、material groupの完全被覆も検査 |
| 半透明の重なり／非tone mapping材質でPNGと画面の色が異なる | 画面と同じ描画経路へ変更し、RGBA比較とhelper復元を検証 |
| PNG encoding中に画面の再描画が遅れる | 同期snapshotとサイズ復元の直後に再描画要求。encoding callback保留中も画面更新を確認 |
| 未使用POSITION頂点が外形寸法へ混入 | index・drawRange・可視material groupの範囲を走査。対応するcache失効条件を追加 |
| 非有限geometryからNaN寸法や不正anchorが作られる | 非有限座標と保存範囲外anchorを拒否。計測の正本を汚さないことを確認 |
| 保存視点と現在cameraのup検証範囲が不一致 | 両方を同じ範囲へ揃え、呼出し後に保存不能になる入力を拒否 |

コード修正の検証対象commitは `4ad8b4c61850e7e47db2ff84d943f48f2a9172d7`。独立レビューの未解決指摘はありません。STEPでは別途、透過を持つ自作fixtureについても色・opacity・反復配置を確認しました。将来のImporter更新による階層変化まで無条件に互換を保証するものではありません。

## 最終ローカル検証

macOS arm64、Node.js 22.18.0、Chromium 153.0.8010.12／Firefox 155.0／WebKit 26.6。以下は上記コード修正commitに対する実行結果です。この後の変更は本記録の追加のみです。

| 検証 | 結果 |
| --- | --- |
| `npm test` | 330件成功、失敗・skipなし |
| `npm run build`（prebuild型検査を含む） | 成功。既存のbundleサイズ警告とbrowserに使わないNode SDK参照のexternalization警告あり |
| `npx playwright test` | 3ブラウザ合計90件成功、失敗・skipなし |
| `RV3D_PREVIEW=1 npx playwright test tests/e2e/production.spec.ts tests/e2e/asset-tools.spec.ts tests/e2e/additional-ui.spec.ts --grep 'published\|lights exposure\|asset panel\|PNG presets\|review views'` | Pages base pathの配布buildで3ブラウザ合計18件成功、失敗・skipなし |
| PNG出力 | Full HD／4Kの実pixel寸法、透明alpha、画面と出力の色一致、helper復旧、encoding失敗復旧、encoding中再描画、ガラス材質の資源数一定 |
| project／モデル | 旧schema移行、レビュー保存・再起動復元、STEP実Workerと保存再解析、Undo、参照切れ・再取付、local-only glTF Worker |
| Actions | PR作成・更新に対する実行0件を確認。最終の手動Pages公開だけを使用 |

公開先は[GitHub Pages](https://takayuki-minagawa.github.io/Render-Viewer-3D/)。マージcommitと最終公開結果は[PR #9](https://github.com/Takayuki-Minagawa/Render-Viewer-3D/pull/9)および[公開workflow履歴](https://github.com/Takayuki-Minagawa/Render-Viewer-3D/actions/workflows/deploy.yml)を正とします。WebKit自動試験は実機Safari・低memory端末を実測した保証ではありません。
