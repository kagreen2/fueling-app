/**
 * Athlete-only light rollout guardrails. Run from any directory:
 * node --experimental-strip-types scripts/test-athlete-light-rollout.mts
 * Optional deep QA: --baseline=/absolute/path/source-baseline.json
 * No network, effects, whole-app build, tsc, git, or external fixtures required.
 *
 * Digests were derived from the pre-rollout source snapshot, not from styled code.
 * TS AST printing removes trivia/quote differences. Full function bodies retain
 * hooks, queries, calculations and branches; JSX is a presentation placeholder.
 * JSX event expressions and business field bindings are checked separately.
 * Only CSS class literals and the named presentation-only declarations below are
 * normalized. Chart light-token aliases are normalized without dropping formulas.
 * The sole approved callback addition is the challenge loading Dashboard exit.
 * Fingerprints are intentionally strict; review actual business changes instead
 * of updating them to make a test pass. This does not replace browser/backend QA.
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
const root = fileURLToPath(new URL('../', import.meta.url))
const require = createRequire(import.meta.url)
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const source = file => fs.readFileSync(path.join(root, file), 'utf8')
const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex')
const expected = {
  "app/athlete/layout.tsx": {
    "signatures": "e5c0629a649955ec9759ea4b2fc37ebd80008865dabc940c559b7c94daebf85e",
    "controllers": "654bc46c3d0ad6490926c0d26e54edbc41e300a1f13fd7c75708b04d5e3d677f",
    "top": "2b8552736529d84b68e9eace612f69891468e21466c9918bc496bd853fc7179d",
    "events": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "bindings": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "queries": "c506682889a5d7cfcc78fa513c525bc2fe5b5141483b4924327274c93bb344d6",
    "hooks": "e7838cef8f0bd20b62b82c4b005ecff71d90a3ef5f42431ccd27037a5631e4b0",
    "types": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "imports": "96b66aa9ea0a0d54c04064d5ca7a1cb80652327996e5837bda1ea571951a82f8"
  },
  "app/athlete/page.tsx": {
    "signatures": "2e89ae45af10e60226886bd7a56648eb164385ab59cd65935f933ed69e6c50f8",
    "controllers": "bc05756512d8a000129676f78ee3c0d12d39c3f5ac12f563dba827768a0d5715",
    "top": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "events": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "bindings": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "queries": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "hooks": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "types": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "imports": "7374bb1dc84b84981402dbe346e59e66955ba99924ac4a1a94975eb2beeb7adc"
  },
  "app/athlete/biometrics/page.tsx": {
    "signatures": "92877795292a2d1432a6b3b941bb3ff9922663db697f19362e6227794235b7c1",
    "controllers": "12acfe4154e6ab710a2d508e4c824435728e3a176dee67a94b500f5fd138172a",
    "top": "88ebf8dacc6397d5dae4e4c2c0c6ae92e4063c9916d79cd955cc3631af67ca14",
    "events": "32463e41f86142269b89dca84a3211eec41d4d1f27c377aea4e674850d520a57",
    "bindings": "ed34248fa0b229ae2e04e23e669f3324d575c1b9cb69c64aab930e17fc34a41c",
    "queries": "6aebef76d56ecff3b4cc8eafff19e40e74363039e762c797e8c0d59ed1dd0943",
    "hooks": "7036c8fec9d1cf11eef4ec59aaa884f184096cb0967a73494266ee41ca3c8492",
    "types": "644628a7e13693674b11d24f75ca605fbd180e47ca7aa3b507007b3c1d7167b0",
    "imports": "a1bfb77b035ae1851abe14ce90004031c835ce4976c225e808eadd97d123da6b"
  },
  "app/athlete/challenge/page.tsx": {
    "signatures": "2635bb4715fb132232ffcc43d7c3fefaa9ec4d52a5108c4d8f4af4da3c9bc2ba",
    "controllers": "cbbae232bcb78416283376db2fb505940d19acce83544d311ec9372950f4e4db",
    "top": "11a73b358c2add310c24e11bbe6babe83f14a0119eeb55969e3e7ea95413d487",
    "events": "362c99a312876db930925c4d689625b8c6eb907367082b24211b0a3845ab04dd",
    "bindings": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "queries": "aab1da99ba4285948382e01e2d1cd6fa6c5b8f3012dc99dfd286da19b8f6e86a",
    "hooks": "4afc124b1c3524aea1474826f76a02b582d290d79310aaed84463550a45a4ac5",
    "types": "8ce44031f28894c2d76b0007133cb77eae3738a1c0a00e3e3c9451883a900046",
    "imports": "6d234b0ed91c37816f7d79fb97308095d9085027b8085534dc4e6efb55a5c149"
  },
  "app/athlete/dashboard/layout.tsx": {
    "signatures": "f4ff2a836e30004259078951987c308e1e496cd4101c14478a6efebc9d3c0ea3",
    "controllers": "ea72e8cc5012fab483767cec2cfb606a71b36e6ba28ca15b1e9ff6902d72c904",
    "top": "c65df6fd3a06daabd30e359b36c9620d0c8013206b130788b63cedc842cbfdad",
    "events": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "bindings": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "queries": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "hooks": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "types": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "imports": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945"
  },
  "app/athlete/fuel-journal/page.tsx": {
    "signatures": "20ea05c4b9d73d748dc9a5b5a315d9dc4d1143a6aa9dccdc578a72a6af82f0c9",
    "controllers": "a38baca0d9601e2a1970df79d4292fd23a29ca492bcb010a2187685d9b1b7b34",
    "top": "9414a823b315a06598fdd79574d726a10c4aabaffc21860b47aa205908fdadfd",
    "events": "5f8766c7bebac521d7d3c425d00d66e29b0fccf1f342f41c5b7129005802cb75",
    "bindings": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "queries": "07d0dc0707208522d3a7da70bc6769dd57582ca54f95972128e05c4398ef7cd7",
    "hooks": "a5a2ddff083dfc6a8b7988e3448b2b9a364e5d5cf26c7ba339c3aee413a48a79",
    "types": "1d4898764d3dd2866c839681d66741a20865f0fa3a8cd9d7590953de940401bb",
    "imports": "0d96654cb346e1fb9253e437ed5cbf339eeed5de3e6272c77cceb4fd8b7ace32"
  },
  "app/athlete/hydration/page.tsx": {
    "signatures": "8e908be619e2823677615944d54cc08bf6730ed65d2d3e637ce9f5993d25930e",
    "controllers": "252048e56aa245e8532a7b05f8bba904dc0da662942e564147c9957436d9f8dc",
    "top": "d026773f60927c1c637b6e1658b7708ff7ae089bd2a2fe2856711eb19c19440f",
    "events": "8c61564b5a650970160a7c88ace8ddcb480cf48cf4de5ec2cd8bdeba6c428a22",
    "bindings": "70c88ef9e058f6e3f7cc8e3323d66b90ef0c5ed067367bfcd3b14cbb038c0db7",
    "queries": "23d20dd84f1135f1d88c58302c71aeccef6a9c703079e6fe36ee8cf4e0de96ac",
    "hooks": "405fe34e6539010456735587640018a3a9530c6d0c48cb83832d33dd6ede99ab",
    "types": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "imports": "db87a8fa93f7ada92f6a96ee6a173f1764ceba394f1a58c01d73640cc17bc550"
  },
  "app/athlete/meal-assistant/page.tsx": {
    "signatures": "d77ff40944e3de9d17f6dde96c7056c58de37917d0dedd141ea087d65f9882c7",
    "controllers": "e78a62dcea26910600a44146e0dd49c107c139070dffac6cdad98a8d63c79ba0",
    "top": "998061de7d029621702c56ee6b4b712b482b1dc4412ffcb5d770a94f8b4cb217",
    "events": "871e482ae03dbfb7cb197c654021b0b0bf448aee291eb92e814b0b0a949fdd4c",
    "bindings": "c475556c1d83b583293cf139fdebd286593442b853a3b446ce831f8b038bc6ea",
    "queries": "13954322d8800e6f8eb9439c1ba2af4e7e7681a0ffffb0112215ba7a5fb2c0c5",
    "hooks": "18018c942b8b86fbd00658012dbeda745ffc1d4e9df706a1c77dc59573a31986",
    "types": "d35782d566ca2f4958a32ee6735eaddc5fb82892af93893306f4b62deab6dcb1",
    "imports": "96b66aa9ea0a0d54c04064d5ca7a1cb80652327996e5837bda1ea571951a82f8"
  },
  "app/athlete/meals/page.tsx": {
    "signatures": "ae1a7d0115ac6ec4add361fa397f06c4a6f07020d3fc658a43cd65610121fb1b",
    "controllers": "34506072847cfa75a03175e20b6a18daaaa30fcf96cce56e49d347d5a5d4e2ec",
    "top": "9414a823b315a06598fdd79574d726a10c4aabaffc21860b47aa205908fdadfd",
    "events": "0678860ece3bbd0f3ebad5e40a18b74ca0e67730c906144924cacb829877a9f0",
    "bindings": "28a2bec488d8fcfd53abd36f423c4bde5095be408873288658d25efec79c8a79",
    "queries": "04e56d296446f9036153c73aaeed062c22ec71ea1608329ff04c164efbb28bff",
    "hooks": "7e6f646698c7e85c35df1bc66966e82cac80e53abc2a707b04aac1427bb5f6ce",
    "types": "bdb141fc7df6843c90995f680d099508574d539183bccfd1957460dd07fb5547",
    "imports": "5172b98e34182ed291ba1cee2c24b2908bb1ad76c36f5e3a13c1c91551b29cae"
  },
  "app/athlete/onboarding/page.tsx": {
    "signatures": "86a201d03100b3dfcda347139e9265abcf36a4166b77801af2e7ef76a49287fb",
    "controllers": "cbd84a36ec51fb0b503fa4b5348986edfdc573bf8745d038a7767d5266e1b8d4",
    "top": "2dad17ecc24f8324d987ad25f2cc5bf13b88ae7301fb5ff48bbc9df7c2e4a40c",
    "events": "c6698c1dba36fa4274393a00ac34180598108378e15bdc2244cb6ab2771c691d",
    "bindings": "07a5522409751d7b078f8125ee92a143e0204e62070a72f07e27255993aa485e",
    "queries": "fe684b174a0ff5b7cf7b395a6b30c088d34ec3edf6f04efb1da6f59ec590943d",
    "hooks": "9a4d923515ce0d0be564d9f2d7a3d0eb48bd832ba49dbdd1905a38f3570aac5a",
    "types": "3116347caf54a2c7aa02819e805e27612f6f39b1e3acb7243df6164a65ea6683",
    "imports": "db87a8fa93f7ada92f6a96ee6a173f1764ceba394f1a58c01d73640cc17bc550"
  },
  "app/athlete/payment-required/page.tsx": {
    "signatures": "78f1809ee10fbc4c96c0d6016b4c45fedde697263e849ee993a0a694437fac52",
    "controllers": "e1ad39abc57b473832faf9aae4a225be301f7e9d50ea65f8720e630d0761a996",
    "top": "9414a823b315a06598fdd79574d726a10c4aabaffc21860b47aa205908fdadfd",
    "events": "2710ae1779546acf9b15e4af410bf9c0d5a234e4cce2af7113583c7b1b496f7d",
    "bindings": "52ff6cd435059f6521ad9cce375835de0d04e27e826cbf1821350c0a5f7e338d",
    "queries": "cdce92c6312a1b88e55292eecfc3cdd7bc83b711ffaf1b4eb743ccccdde21d1f",
    "hooks": "2d7d0b3160fb9a209c2f6e816f9b95c9a3d32bf40cb53167dd9f45b8bd5cdc42",
    "types": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "imports": "96b66aa9ea0a0d54c04064d5ca7a1cb80652327996e5837bda1ea571951a82f8"
  },
  "app/athlete/profile/page.tsx": {
    "signatures": "55efe9cae3028d15d87a87311514fe4187af65d6b80fa87ed913a55232f24cc4",
    "controllers": "4b52a85b6d8487023e043e3be6b82e91fd6b34612e12f4e703db15e4dac25ade",
    "top": "62759743146deacad97cbdd672391f1e29786c73e63c5188b456fa08c064b86b",
    "events": "f81fdaf9aa855a14e440af1f354fca97510a46f9308bc4f22570d11870584f96",
    "bindings": "e6227c5dd5b6e673b23adf3cbee249e54e3770b04d828cbc1b7568d365111cec",
    "queries": "67f17a73db24e8780e05db9d3b4e2281f78fd920f246875e49d18cecc6a361ef",
    "hooks": "62d9fa99ec239ec97d388a794e4e14071c7830134a62f59634d11b99e7efd3f8",
    "types": "743f295638f429611d95bd67408487fb6596a7a638242289c6f5536cf482df29",
    "imports": "4ae3266247d2f12911a17b85886e8dc5c1c10716311e9893ada409ad7b691d99"
  },
  "app/athlete/progress/page.tsx": {
    "signatures": "4c37dde3f6a90cf17fbf444d36a1a2bcb601e7d81b4d4f30f3b712b17141460d",
    "controllers": "ad4f885bd247811057f7b1f5e0f77a15c9909719e0824e552abe1d83a6989285",
    "top": "b55ed88b640c3910952327cec56795c4b0701de5fcefd60dada413f6356ed6e7",
    "events": "c70ce288a25a6b7d4897b44ff14bdc17063d3e213d3c15a0971ab7a3f4656d6b",
    "bindings": "65d41c102e0e1942929fab15edc8b3fa26afc718f57fad0475904b6db78e3cff",
    "queries": "5a092489fbc392c251a0bec72c4905700a29c04a40a417dfbdc8a2788a0c1bc7",
    "hooks": "c2422b12971a836ab5d8d8b2a7880e0440530485990dea42eefe95687b7cb312",
    "types": "46f4ff676f0bb6d288fe0f30136271add01e84982485ec8fc938dbe3ba40fdd1",
    "imports": "6b1e10ef37cdd1f5b5d5c4fe1b99072c4bfb2b3c338a46de19cf4f1ff2c1ba56"
  },
  "app/athlete/resources/page.tsx": {
    "signatures": "4a9990ab0d4d29d9f32cbb0ae2e1fcaa507203cb3aa8a4f8f2676dfd1a06f5c9",
    "controllers": "89fc0f282bd96db988205270c7eef1efcfca3ef5c8081164fe7e22668f34c333",
    "top": "c65df6fd3a06daabd30e359b36c9620d0c8013206b130788b63cedc842cbfdad",
    "events": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "bindings": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "queries": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "hooks": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "types": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "imports": "f60db0951c375e066b90b188f0c10eef0b6c24711ea04b89bc03e3a05eec5bc2"
  },
  "app/athlete/supplements/page.tsx": {
    "signatures": "87055dfb0e93b03dd6fb1b2052df9917d24beebd4e400256ac304fb8291920ef",
    "controllers": "e2c784edbf27a54d7456725028dfb2c59f715a8dfd8ae5897aec9873e9ecd304",
    "top": "5e50a264a9e6a7462978f22bf45e558dd0338a680cbeb55cdb55e6244d060a8d",
    "events": "5882922b4e20c00998260f832ac1aa8cd3aad8a6705c4242196a0fda9f85f8fd",
    "bindings": "5561efbaee77125dfe20319a7407f26c2a521a2d54106d0c37d1d3b1b4f21c0c",
    "queries": "cf8acbed5cbf1dc95efd31a5242e25ac73c227db99c98d52d7a31a6cf19240a9",
    "hooks": "71ad0a78109f16db24ba9e15e217e1ed973b5d752e121ca138b020eeadf24e90",
    "types": "4a694687099aac67912ec723251f14a5a603a717dc2717f529586116e11f1a3a",
    "imports": "96b66aa9ea0a0d54c04064d5ca7a1cb80652327996e5837bda1ea571951a82f8"
  },
  "app/athlete/challenge/intake/page.tsx": {
    "signatures": "e88a496b85219ca1fd794d8cabb788250102fb7be8f27b2b831943b129e35328",
    "controllers": "08b374928cc8987ac10a09d0f3a0a20083a38d5a49e7e62fd6b037a32bed9c64",
    "top": "e389d9e703e69c4853f76b6cd8171cb7dd9371b7d3c14d26d1107e370d6ae1f1",
    "events": "00186defc642d1f087e9c0ff8de587ec443999601319279881d762f0d03976b3",
    "bindings": "9b4632f060058e418f4586f86c99955e2bfa9dd461b466843187d16178d200fd",
    "queries": "0569e03ff0832c26a7d545958450abe9606bdbc1916f0eaee045105c06f2d3d1",
    "hooks": "14ddc3adaa2413b3e9a8537711b363736311b4b94267d0e8a5d6a0ef33d7f3b5",
    "types": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "imports": "6d234b0ed91c37816f7d79fb97308095d9085027b8085534dc4e6efb55a5c149"
  },
  "app/athlete/meals/history/page.tsx": {
    "signatures": "6c740cc8826bef1bb4fa84ead2b267928c4f836ce2a373fe4868adad86f612f6",
    "controllers": "a56a024c780e3a56819b7f050237111c00833c7e7d5a8e40d5e48834b9f7efd0",
    "top": "9414a823b315a06598fdd79574d726a10c4aabaffc21860b47aa205908fdadfd",
    "events": "1cc59d65723425c27a1e8078a4b557a0ca1a7f16d8b914fd3d7a906b6b34011c",
    "bindings": "71ccff8820321d8ddfd4fca2e143393c2b52a1a6426eac6110628568671e0cd7",
    "queries": "cf86d178d84bd01b828b5639d13e4c8c9fa45481c4350d680f0de19189cf5579",
    "hooks": "af8e177a73e17b74a2b15b7d09700e317ac5a1ef53681577519b984d7489e914",
    "types": "d60699488a8f86af7b0def91b5d36f7e105c4c018f7fc2e0d1a0f7c939fe2a1d",
    "imports": "5ba0d5d01da0ac9d135959c2f442582403e37b02e90039ab579fb299a2006255"
  },
  "app/athlete/meals/saved/page.tsx": {
    "signatures": "d2ad796093af40a2d31716fcff681b32218fff19a36d95f46d16318977fb131b",
    "controllers": "b66658cc10d1abceaabea11a15be11bd7df4e3596e12b64ef304478a9d51e8e2",
    "top": "5967731c37de215fddb5c11428678d62ed26824f2e60d364ed976502acd45252",
    "events": "be1cd41ca837d572c0ed6c4f386c2d0dbe68dde33c2b78752bf911a1ac397d62",
    "bindings": "02a2ac0e8f6e83a76feb26e5f7840a4e7559830db0d869b2ba9b6e0a1c78e7a3",
    "queries": "53052f721a52e04ed087280294323ab866c601dddd8d38e78fb071f535a6ca86",
    "hooks": "460396180d741842ff94a148e8d451e313a0eca918d4882f5d840136d60c08f5",
    "types": "531c8070dda8a53da6bf03a2e6eef3644042d8e7d143405656a47a33c4f1267a",
    "imports": "5172b98e34182ed291ba1cee2c24b2908bb1ad76c36f5e3a13c1c91551b29cae"
  },
  "app/athlete/resources/[slug]/page.tsx": {
    "signatures": "dea9cf46d3ac276a76a81437b64cb2d9ade9e67374ac1b71d3229eefaae5ac7e",
    "controllers": "a9917784b34bd27a91ca52bcd29aa6c5d2929ca72ab5b11ee7c6288e4c0a89c2",
    "top": "c65df6fd3a06daabd30e359b36c9620d0c8013206b130788b63cedc842cbfdad",
    "events": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "bindings": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "queries": "432ef30c8f0b0187e1fcc492e5e7409b189c3567a27adf7d2afb0463be3be52e",
    "hooks": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "types": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "imports": "cca763b1d04c11d6919a9b2681b1bd673ade0e0e2ee8effcf838585507bab756"
  },
  "components/ResourceLibraryClient.tsx": {
    "signatures": "52cd643f62e0b2fb2033f9703000b875e92a2e39076f1b9ddbada8d0efc57b61",
    "controllers": "a233f4d0d3f9669249686c8143f9146e38703fbd247e6adba37eb28977c611db",
    "top": "2e7980e30bd11d2daf8d80191e1cd981295c6e7b571f4fac3880294fbdc6dfbf",
    "events": "ce584e71af4830fc0f7f30093761f684d68931bee9b659c631bc250698be8086",
    "bindings": "fea2fe74ab30aaa430cbd05002174a2288e68c57b231036b2e1251f42eab3a86",
    "queries": "a4764aedcbdd1fccc7b34954b7c50ce4990eb4cf6483a26d82ff17abf10b8d81",
    "hooks": "9c9c7ab65c498f21edcd1bfaa424cde6ce04b65443cc58fba822d7ea69cd88cb",
    "types": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "imports": "1da5f81560355bcd70e9482670e9b21426767aefe0e8141a2721161823e68da7"
  },
  "components/ResourceArticleClient.tsx": {
    "signatures": "c823e4fa95313e2f08607620668043ff1a69c239077bd63f926f05250aa65234",
    "controllers": "4738b4e21667452a45f1389c12449e92ee4c06e60f1b9005dad11dc187f4aa2c",
    "top": "9414a823b315a06598fdd79574d726a10c4aabaffc21860b47aa205908fdadfd",
    "events": "f0b94021b19e20f874fbbb617149deb5f51479400203ab2027174ab815fbf2b0",
    "bindings": "56b46e5dadf47d82a9481c030736ceebacd5289823780397a72e27df4678f478",
    "queries": "bdb42c6d3a371e4d4020daa3c86bb5904230d8e21f81d9a060d1fd9a3d556124",
    "hooks": "4fc510181f6517d65c4646ffbd9ed0c2b4ff430e97f4cf5fb13530692a3c68d7",
    "types": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "imports": "4dfb3acbe65386c3e7802e647d84cda7c07641c5ec793d7e8e55ea8157f705c2"
  },
  "components/InBodyProgressCharts.tsx": {
    "signatures": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "controllers": "99fb52a167282f9d4af850f7f21c28d33a49dcd61c23b5a28954fbd8861a246c",
    "top": "3782953dea3f8d4996905fd079084f2c60e391998ef99ba78cafe1fa60dd2ed5",
    "events": "4aee7cfb22ba30db544d47f57e27ec1cc5b121733121a08ab37194d9017124ab",
    "bindings": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "queries": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "hooks": "45b3f04ffe8c512f51c276960ef29940f13ab05fa4ba8585142e7a3414dc1242",
    "types": "0fc5212be8715caa2a1657019f2eea6fd940e36becf002d317e922ab71e49c39",
    "imports": "1da5f81560355bcd70e9482670e9b21426767aefe0e8141a2721161823e68da7"
  }
}
const darkSnapshots = {
  "false:0": "4885006d3fe982ee633fded31db3fc7e9cdd7e98a0a0f710e03d909eb7378149",
  "false:1": "53806d21721cd5a89fc5c0f15669c6abebe0b8a079d315e25bcb0cd26f04ebe0",
  "false:2": "360a7899726cc5c399828a1fcbcf2c2ce5d4a1a757da0090036709f9a169800b",
  "true:0": "4885006d3fe982ee633fded31db3fc7e9cdd7e98a0a0f710e03d909eb7378149",
  "true:1": "bb022801ea8296a32e543d357d6c7930d0fe010b355317d1207247ddb4db5513",
  "true:2": "36ffc74d942ba8c819aa0c587e23b71bcae79eab6e70ba4aae09ab84a26abda3"
}
const jsx = n => ts.isJsxElement(n) || ts.isJsxFragment(n) || ts.isJsxSelfClosingElement(n);
const cssLiteral = value => /^(?:(?:[\w[\]#./%()\-]+:)*(?:text|bg|border|ring|from|to|via)-[^\s]+)(?:\s+[^\s]+)*$/.test(value);
function project(text, file) {
 const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
 const printer = ts.createPrinter({ removeComments: true });
 const styleOnly = new Set(['LIGHT_METRIC_STYLES','cyclePhaseStyles','fieldStyle','choiceStyle','inputClass','labelClass','checkboxClass']);
 const chart = file === 'components/InBodyProgressCharts.tsx';
 const clean = context => {
  function visit(n) {
   if (ts.isParenthesizedExpression(n)) return ts.visitNode(n.expression, visit);
   if (ts.isConditionalExpression(n) && ts.isIdentifier(n.condition) && n.condition.text === 'light' && ts.isStringLiteral(n.whenTrue) && ts.isStringLiteral(n.whenFalse) && cssLiteral(n.whenTrue.text) && cssLiteral(n.whenFalse.text)) return ts.factory.createStringLiteral('__CSS_CLASS__');
   if (jsx(n)) return ts.factory.createIdentifier('__PRESENTATION__');
   if (ts.isVariableStatement(n) && n.declarationList.declarations.every(d => styleOnly.has(d.name.getText(sf)) || chart && ['light','metrics'].includes(d.name.getText(sf)))) return undefined;
   if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return ts.factory.createStringLiteral(cssLiteral(n.text) ? '__CSS_CLASS__' : n.text);
   if (chart && ts.isIdentifier(n) && n.text === 'metrics') return ts.factory.createIdentifier('METRICS');
   return ts.visitEachChild(n, visit, context);
  }
  return n => ts.visitNode(n, visit);
 };
 const print = n => { const transformed = ts.transform(n, [clean]); const value = printer.printNode(ts.EmitHint.Unspecified, transformed.transformed[0], sf); transformed.dispose(); return value; };
 const signatures = [], controllers = [], events = [], bindings = [], queries = [], hooks = [], types = [], imports = [];
 function visit(n) {
  if (ts.isFunctionDeclaration(n) && n.body) { controllers.push([n.name?.text || 'anonymous', print(n.body)]); if (!chart) signatures.push([n.name?.text || 'anonymous', n.parameters.map(print)]); }
  if (ts.isJsxAttribute(n)) {
   const name = n.name.getText(sf);
   if (/^on[A-Z]/.test(name)) events.push([name, n.initializer ? print(n.initializer) : '']);
   if (['value','checked','disabled','isLoading','min','max','maxLength','required','accept','capture','options'].includes(name)) bindings.push([name, n.initializer ? print(n.initializer) : '']);
  }
  if (ts.isCallExpression(n)) {
   const called = n.expression.getText(sf);
   if (/^(useState|useEffect|useMemo|useCallback|useRef|useDeferredValue)$/.test(called)) hooks.push(print(n));
   if (called === 'fetch' || /\.(from|select|eq|neq|gte|lte|gt|lt|in|is|not|match|order|limit|range|single|maybeSingle|insert|upsert|update|delete|rpc)$/.test(called)) queries.push(print(n));
  }
  if ((ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) && !(chart && /InBodyProgressChartsProps/.test(n.name.text))) types.push(print(n));
  if (ts.isImportDeclaration(n) && !n.importClause?.isTypeOnly && !/components\/(ui|athlete-ui)/.test(n.moduleSpecifier.text) && n.moduleSpecifier.text !== 'next/link') imports.push(n.moduleSpecifier.text);
  ts.forEachChild(n, visit);
 }
 visit(sf);
 const top = sf.statements.filter(n => !ts.isFunctionDeclaration(n) && !ts.isImportDeclaration(n) && !ts.isInterfaceDeclaration(n) && !ts.isTypeAliasDeclaration(n) && !(ts.isVariableStatement(n) && n.declarationList.declarations.every(d => styleOnly.has(d.name.getText(sf))))).map(print);
 const sorted = rows => rows.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 return { signatures, controllers, top, events: sorted(events), bindings: sorted(bindings), queries: sorted(queries), hooks, types, imports };
}
function dataExpressions(text,file){const sf=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),printer=ts.createPrinter({removeComments:true}),out=[];
const jsx=n=>ts.isJsxElement(n)||ts.isJsxFragment(n)||ts.isJsxSelfClosingElement(n);
function contains(n){if(jsx(n))return true;let yes=false;ts.forEachChild(n,c=>{if(contains(c))yes=true});return yes}
function print(n){const result=ts.transform(n,[context=>{const visit=x=>{if(file==='components/InBodyProgressCharts.tsx'&&ts.isIdentifier(x)&&x.text==='metrics')return ts.factory.createIdentifier('METRICS');if(ts.isParenthesizedExpression(x))return ts.visitNode(x.expression,visit);if(ts.isStringLiteral(x))return ts.factory.createStringLiteral(x.text);return ts.visitEachChild(x,visit,context)};return x=>ts.visitNode(x,visit)}]);const str=printer.printNode(ts.EmitHint.Unspecified,result.transformed[0],sf);result.dispose();return str}
function walk(n,inJsx=false){if(ts.isJsxAttribute(n)){const name=n.name.getText(sf);if(['value','checked','disabled','isLoading','min','max','maxLength','required','accept','capture','options','href'].includes(name)&&n.initializer)ts.forEachChild(n,c=>walk(c,true));return}if(jsx(n)){ts.forEachChild(n,c=>walk(c,true));return}if(inJsx&&ts.isConditionalExpression(n)&&contains(n))out.push(print(n.condition));if(inJsx&&ts.isConditionalExpression(n)){const copyOnly=x=>ts.isStringLiteral(x)||ts.isConditionalExpression(x)&&copyOnly(x.whenTrue)&&copyOnly(x.whenFalse);if(copyOnly(n.whenTrue)&&copyOnly(n.whenFalse)){out.push(print(n.condition));ts.forEachChild(n,c=>walk(c,inJsx));return}}if(inJsx&&ts.isBinaryExpression(n)&&contains(n)&&[ts.SyntaxKind.AmpersandAmpersandToken,ts.SyntaxKind.BarBarToken].includes(n.operatorToken.kind)&&!contains(n.left))out.push(print(n.left));if(inJsx&&(ts.isCallExpression(n)||ts.isBinaryExpression(n)||ts.isConditionalExpression(n)||ts.isElementAccessExpression(n))&&!contains(n))out.push(print(n));ts.forEachChild(n,c=>walk(c,inJsx))}walk(sf);return [...new Set(out)].sort()}
const renderDataExpected={
  "app/athlete/layout.tsx": [],
  "app/athlete/page.tsx": [],
  "app/athlete/biometrics/page.tsx": [
    "b9c6e883d712b084195531fb1ddec35c2b52529e0d88b90258072bb098154d63",
    "77e6bcf79d5e74064b460d1b756c5f6aafb666bb63ef024480d840e6f15d8ada",
    "0ba469fb2c8daeedad74f89465d3c39354f757ab34c8391a638e8cceaf960898",
    "fb3f9922e67bc9aad6c97b694b859e9db053d9554ef743767792e02f825c97b4",
    "66c4f44d5dd55969b2cadecc5b4ab2768ca8c30d10167b909b543b2c0150c86d",
    "1fe72640d1b4b106a6e392a2be2843b5c254c8703fdd64d9d6192ead7d93e21c",
    "3c97e983f8f54e2379826be82cc15b4c9ac286f614ac1fb1d3c12c7a5d787dcf",
    "fa10093617352087eb3bb963e386c3ab57ecf8862d881e524e81c8a2889f622c",
    "3e052c0e242ee5314f575a5785752bca7fad6ae868c95f2ee613dce4bce8b35d",
    "18ed1cdc9388ed0ac02a2c26c6c8d1e71e0a1b91005f1f65da5916197fc94faf",
    "9df98d6438bced38a9c9086e084e74f73b0086172acaac108e00eb34094f2e36",
    "b27795c7c3127ed7bab3d251c2cec8d07764b56e2ab0d1e1e6032f25bd1558ab",
    "f1d58fbb264a7ece6a4e03fa9ad57b1745758ffd61a54c329426da9108dabea1",
    "e14eef1cd3c7512c35c1f7bdee284766420406b1e2bfc6a92380761dd2907fc5",
    "4721fe36e827a6285881ab3e32ae40d21f9039b3b0f6b1a8f1097a26c0526aec",
    "8ed02216e5e3576ea8e3060e6bdc11757e84bbe260f34a0de66595cc12ed7e4f",
    "215d55de6f6bfd8121a2435650a69e18111f353f1595d8ab4aa66fe3a8e13ece",
    "234cb9a3c1fe47a1bee560b992401bbac100bf3ca6b4ae8928036918590074ff",
    "2e659a232addac31a3d3bdc204859630f8340269d3a59b2e94e71854897ccbc9",
    "0c1e51b95a523a3a6826097dca801972bce916b21137cce3c13c707c4456bf15",
    "d497f97c44eec7c80adedff0995ef5c67277bda3fb48ea2cdf0e6f5f8dd560da",
    "7b89f7d54ad422556b2418aa053595f855b5ae0ca6be3536ce92af9daad12e66",
    "6a03bd718429574676796fbf41d2a949a3b6b5301a9772c8ec444ea651593037",
    "e0c78a5443d40018b50d3d6d9ffdd385dc565bd3931aecb683ffed8f279e666c",
    "2af55b9338f0d2f760b56b9d7881c94951f5549404218e8e13de17da195ef719",
    "37fcfe29b7819c1c4e1133e740d578261775677fe7afc23efdca4672c2fbe513",
    "e2f3c11e81725fdc10ccb570291c6cd7eeacda240f335b9a1785972e06c12b5e",
    "502673f28f8533cbd3787275fbd41744eca336f2d572347b384a24e81866d090",
    "28a5cf1c38217ad67fbd61b3216263652e6e6c8c6cc73d993ee670cf17dd9b55",
    "70ffd0d5287923fc26f93272bc91cf7534b59b9db8324ca10193d7c19efbe3f8",
    "ffb6e9010f2a25fb6b180520209672188a08f00e98611d743548f05ff67091f9",
    "34ad47c1fd145bc6f0c1b0edda171e9fe08277c77ed348931bffe2a35a700388",
    "156d0bca7c2175a529626ab52e77a646549c549f783ab9c05e6e0d279ca9ddf5",
    "5db773b072a17f329fa57cfd4669c5308d80c76f5e00636326ffb97c34b5d287",
    "3495ef6ade79da7f79b81a46525d51554e9ff6f89f2caabbdf2c949d22c028cc",
    "f902db6877daebdc199ed1950d0dc255cf63782fcb21095f8f4a41001674c28b",
    "daac39c3fa9c2b5f6a0d30425a2f494096892d260dc740bafa1bcd0bcc230e67",
    "a68d76c8838cd1258c824263fd7223caea11f7126b8841c1dbb82f0f57effb43",
    "07d74b5128b0da269a5cdbacc7b9d710c14d6a7edc6a3a1dd1641c49f5b03016",
    "6783ae7b968ef2d36d36dbbc36e825e74c9d89013dc09b7112e3168ddbb44079",
    "aaa3caa2fcf787b5830541c8556df4ce0d68f88c89349451816b3689b38fa3ba",
    "ca59d4794bd1ccc28dedc9d9aecd3eaf05d3b80494515ba469b1d8219912429a",
    "c7d953d4c27aa2106887aa870b036f6faacd171f26a16281ebf749f4198faee0",
    "6d186fc0e81773745bc42f1cfb8f20df29de672cf5c79ae4b0dbb31e65bde446",
    "f450a57e4c49deb1d15353c1a88ad0310b47d7d35b8f02427c0b9f16637e443b",
    "2c7429d31dd2cf2eb71a90308e6106556723b47e21f271a3cf60752a4f97c9e2",
    "2563898368bf580719b93cefaa079bb3ef831e3c734cc8fd20a679a4f7348453",
    "e9581dd2d4a49f9c9f2e6f355c515e624f8af9b7307b61272d709f3cff20c2c9",
    "b5001dca56a1e2584e4d33b7ed4a7c0f52794f8a6a4ad415842fa42585cee1d9",
    "44422a338f12b516ea1532d5324a8a4993c6b5241301daf0e527838e49679d39",
    "9b60adb163dc311c72c396630ca1ce8bf31bdd7fa3a67ee4cbb5e0979f33cc18",
    "47c486d0e3a6785bec278b846f5f6f40d0e094fe478106050468cb05b1b2c3a5",
    "e1fbe338b9c4c50f46361fd465301de5a0890b863a1f6200084225bb2a81b512",
    "db02cfd9e59d6c109851fec425ba162aba96b7eb44cfa77aaa65024eb92caaf9",
    "ef47c5c92301d1d4e4b6abe45d924ee4b3142035651d529d278aab97247224be",
    "eca1333f9b8ab094a5ce2d748e84e378e429771b7a2201d8d88a7385dfa226d9",
    "8171d9bd4ce4174e30a7470d7db367572ad30146184ed76c80d95d2ee87b300e",
    "2ee33385d73b2cd913d07f829d64026766acc39cc8ceb08e67c12fa13541c67b",
    "138aca77c4163e31fbbc602c1eece71f4eab82ea84fc26d9f02fc04439874e37",
    "b690279037405c8ddb0d07eb44f6a9a590a72f05bf5df01df0c6dce2afc4a4f0",
    "c432f1d41b9b120521f3c6cc1ae1b302ad24cbcb8e1ba40ec89112d53c732a42",
    "40e05d923348d436a5f2b199c8ddaefaa77067909f8bd7b5827c53fe3d93648e",
    "389bb680e217716eba6991e21b468962beecaf80a873d51edd582b2533a0cfc5",
    "f449711ff7b460951ad9a1ff417993372cb7cbda46d359c31d3eff413e6b3eaa",
    "d3c69812aa8e56ca1891ce0d5075b84eb3a87c8546c538044519c2b875ab662f",
    "6bbe725c41b470a2abe045761e609dd826870a976a3b50b0b7a25c39005f39dc",
    "ad932e6abdccbe4fd5cfeb44fe449294a3bbdf2054499ddfa6e51fde81e68b00",
    "ac4e59562548212b7d00b9813385c35b04f73efdf89e75cce55ea82839518618",
    "abb00f8d1ea8da42f00194976e524f4e78fbb24207fd87ceb3b48d8c03926dca",
    "fd620343c77d46396b248cb8160b474f872bb0855026a1fe8ca09eb88ba6abda",
    "19885a386fecd61600e9613916d9e35909366976cd2cfa12b91751c7dc0be3c1",
    "cee5102c447c5ef827d67382af66c87b071841409b977767f844a52354512028",
    "9280238c050aa49295649dfc93421176b830471450074c691a6b91d812e5d7c7",
    "430b7a3a558f62fd74ae673776f589bb937774b3f829286b5568523066aa806b",
    "5477b8c090dd70420481f95d97f0838335f534b866e2cdcb597325474ea51e31",
    "963ccb6063254c85493d628f63c41290f5fb2bb35ee987c677fae5e8ccfe7cee",
    "2b293c8e49cb31c7c1209132fee3305740a38ebc0d78d65e08bd6137a17980a1",
    "bfadd85ff76e76d68a1cd111fedc6f9fc3ca90bf4f63a02f4972a748f5473799",
    "fa9b57a7385bb6ea404c562d22b8b9b9fec428bd84a81330a914e8478560e00a",
    "ae752d54e860ddd02e5373a43fa985b115e1736d1c07ca663594544e20bb9f44",
    "b851a027688426d36a945bab5f75513d683a720a68cb16016d9ac594aa28b853",
    "ac0b456dada3f6e18560516a5946355b4db6eeb3455cce644ee724c505665159"
  ],
  "app/athlete/challenge/page.tsx": [
    "bfeddede2674b0a0e08611e33f542edaebc790b7b5f16e398e431205c87268da",
    "a8b65eb387b0a04e0f86f753c758f7b5a59b1d86a74ca277d7aa3b2f5ea51cde",
    "160d425dc7a211fce2c041da42a786d09a1a9cd5f12a5d706664740c7ed51ef8"
  ],
  "app/athlete/dashboard/layout.tsx": [],
  "app/athlete/fuel-journal/page.tsx": [
    "b67db9e77249935b4c9fcca3e81a198ca72e5c1712a86f1a55c3dedabe01454b",
    "abe1af606e391033f5ec24d27e49a2a3e8da1b4acba5c44651eb0f66a5ebd2ea",
    "d99405c3c86aa847c2c6e3cfeda4268859a5c7c3aaf591feedc7883636b43ed7",
    "d368c6dd5579c5d7d6713dbf3f7fcb5692b3e519a3b1e6f8886c9f6afb963299",
    "8a8a561337a57b4987aea3bf886a160032144931994f4427bb19feb73bf8dc6a",
    "73c2539330915d1e260af4a422d78e9c3c40d4fdc93a45ddebef8a2ae542c6d0",
    "2e843100fc527c24714078f6d4e1ff879df68b376f1d473b18509195e6c8ca14",
    "6fd9db174c71fb1941f87b3f6e7b92821c02472d864cbbe89207abddb79f3c59",
    "a720afd2de85992cdbcf3ccdc322bd769c690b963e2eca1f401e9b938491274c",
    "f1f7192c8a2a29699544afa2b00cd8c148646d2f1320e9fb80ea4fa3af4b9ef3",
    "4bbc48a12fac74b1c676eef772c6851ece1bc3fc7a7da97f77e2a79f931b233d",
    "5a70aae65081e6541bed892dc21fddbb7abc368cd0c73b5db7ad97da9b6b2366",
    "1bd0f75416b6c53a7a78537126408f7ebce592f883523ea6f68b3fb0fc0297a7",
    "b68c706c179fe479d4989d7a5bdcd6531eb4d37b97915a1777ee9ea0769f136c",
    "686ead1b5153f34ecfd4e9e590f216e87fb950e1c158260a1421baada72f72dd",
    "e2ad706a70d06c18481cff6e56251d142b3922a3a61ebd4ffdc5ec9f717a0336",
    "a74297dfb72b9aa3e2d6645a1b951fedaa2918107759995ff91fb4b62732a6c4",
    "1843494301feb99d22f1b97ac066715c1df02b663855655c8ce43864d3d62e5d",
    "f843266fe08d9867b2513d0c67c9084493f2500a5c971fbf9ae1a496ca3ca0b4",
    "c5df50f71e34013c7b361748120930f9483f867fced427a5b29034478f3dfbf5",
    "ed59d99a1fa058ec3b80e194904f86a1cbd5a681dad9e17d7df54378ff4266d5",
    "ac9c8a2c9f5d757e99ae253fec225fc5947a06d06114f033363697c4c37a6a8a",
    "c725c7a3de57cf10caaf19aa6d918aeada0e98570da2ef42ca60d8d17e66491d",
    "ea4e610848ee7946cfced6310d8c22d4caffafd0d473626c1dc48643caf2b7ac",
    "f0522ed85e3a2e48789ad07cb98a426d4d2377cf34601297c8b622082ddf5feb",
    "3519b5d3f2be2c28c5ca87a7ae89a744c7c74e171dd0c93350cf529304a37135",
    "19ca9f77bb54fe1008d9918c9c28625c78231c79cdca49b4ec4dbb34840d01c9",
    "7732128057e5fd513d81775fe26bd5a6affe3e92ccc90560dcdea4b7e7c61c51",
    "7761203b6d4852ccac969f27bf883d571df7997088bc9d6846ef4181509e4501",
    "94a3164f628c872b728151fc936b98d382e1e342f4c1f46e5364cd495a16f703",
    "4b11bdc6b0fba65d9dc2f3cb95f3c4f050640b3e6f590d1a8b48b9fe06dd553c",
    "a63b1088b9589849d44b3b2258eed0c25c078987465677c71b8143f5d8dcd553",
    "9561b2f82e8e737f3207b1977f4bcdb1b3670aecafcde8a00974fd5c529677dd",
    "4cbcfecfd9e87ef49e51375f33d00a71c3e444c8339b653336c8a3990cb5ffc1",
    "db52375a99d70228a04b36e5d71b2ee120bda4724137a948b2912704dad59a96",
    "a4c36219f35fd284fd7332e8c6cf8e234fa682a0a286b0047f882bb427167308",
    "880114ac5f08c860c7e602bc085f961201a40fd726522f008bb504ea5feecb6d",
    "eadbe205776247c36bd58fe4985d1e54b7870eb0074f1d23a8289cf7e8ef2fc4",
    "c6659c1fce7c503edc042be01251da100fad3996b5e702fe0aa7622a04f184f0",
    "e6cf1a0794c391cd7b365aceb240d35edf36f449f7494c4736575704cee1a0a0",
    "f4b21565812b976e3685c5bcd6513c3d8ec1b2e0a41a6b13bb7f4a31d399b413",
    "dab3db60b8b57525324e480dbe24a5edbbc9a0964f7443ff81410a8060a36e62",
    "0b83e02c4732a5eb5a9991055ef02ffe5d40fe3799a23f5e38a8fcc72398f2a5",
    "3c0697b8a76fd0b427fe2384b93c7ea5b2cca1a45e749bfac1fd8343d731f3c5",
    "d497f97c44eec7c80adedff0995ef5c67277bda3fb48ea2cdf0e6f5f8dd560da",
    "2dde268493d6389b50146e1e98f43ce17da15fcca8eddbd0ec879d145c01ffc5",
    "d04e0e3cbe2f6e2c9d8376de544f5801a58d50cb1bfcc27d5332eebb2dc8527f",
    "9377ce8a33901b48cc8fbe4d9406659e2e5fb42886078c37cdacfebc99a14a80",
    "1cc1496964345639d6187a642cddc960fb1f3fe2bc94f2b865bf7e8a7960865b",
    "7a5b7d52fcff803b399a2e2c0724500c035eacc7352aa748e6cbbaaeaafdbb4d",
    "750821ed197fabf165d9690764ff8125b1681ca96c762f91e03ae65e8063c58a"
  ],
  "app/athlete/hydration/page.tsx": [
    "0648021fb97debd15d57c61bf8f1e80cc08cf02d79559da45f109938e4e1a2ed",
    "4d01709fcd599118652e3b27bd0ca97c802f832183d01f76a034755f2bc62fa3",
    "f7f5b5880a19f5460a4cc648efb9b3f48bee10492bfc47adab433de7ae1a86d8",
    "af1bf9c5bcdbd95cb4436f641b299d7bc2bf0a92841125a55c8f8ab37efd6d6a",
    "8b1d122b711b4657d404dcf2df08761807c0bb1972c65a16e7c1d2b1d214b4e3",
    "809e2a2af567f04c2de898570a396e91894db3135590c0fe7593d9e9446195f6",
    "e40e27a23742420465ede81310fa6831c42172d0206d06b1414d91aa0e8558cd",
    "83e1e99b0750ef51c92215d52583689fa626de022deb7d1999e59a1ba42f9373",
    "51c3f2c1e3d5f3bd7d024e18bb85bc3b302c4cb1517eb3e1d9d3d9338075558b",
    "96f20a4cd8736116273faf6b8a260cd16a84fbbece97ea0d016cb7212a358ded",
    "7f426ad30216a060082499cc572a613ea96bd708fe9dc7e97d44d8f20eac55d1",
    "bf3a29bf0a07068621f9e3785a3d0a025dbe3ad7dafa510353249e32934f0479"
  ],
  "app/athlete/meal-assistant/page.tsx": [
    "a7621f0cb7cd4c4b30fadc1fccfda1022aac6d6008650a1e99d50554db6774ca",
    "9646ef73f0166e1e84414ad367b23298ca9563db9f4dd9d5b41a016528497355",
    "ee2d82d31bc57e6a0d6140150e3cc9851011b917b4e0d9a953a7fe21fb7573cc",
    "88b93d584e8caa85ee025443d2e3a32d4ba07dc3080406111e278c4d106a133f",
    "59dc77e24958d1402527a31e911e04cae522d57cffa4d5cf81574bbc5c788bed",
    "99813d32b1a442e5d84dd27dbcc662bf8a1edba81b2c2ab20d943d6c6a3aa669",
    "f721863fa1be497e5a3645011226af3a7669781a8efc18f5efefb6917c6e083f",
    "6c683afa5484ba7099bb7c020a577cdd613c7566d720ed7317b6d20b1322765e",
    "d97fce786c0ea154a3275e41da64b34a0bb41d1e2736d6f2332d4047861952e3",
    "df72692859895895c79165050a26a4d85570d75c50b89e4f08a287936259817a",
    "b24ec812bf767bdf790dc405799c8e237bafbc3a9178e057590dac0171848835",
    "987c6c3496da0fcf87ebd3d627e9b29a17917c816c795f2fe23774cb0f0e228e",
    "86197c64d763acaff9f0ac0dc67ba0de27d4acded18d030f88747ed82adc15b7",
    "5b4b76c243cb9f654e3087547c6c60b8bd5a40a75364b404fe0951dcd5c46b76",
    "43cf90c7689289076e8c5685f1e39c851b46e4a76b62c9b8a8184e1530d92898",
    "75e10d1fc9a50f48f8a0ebbab6494fab905620b1f2253e0f777a207e374b3bb7",
    "4bea357a1bd9da0facaa4d0c754ec380bbcd2a0976290257f1ac747d4231ddda",
    "743ce3bbf99f4fc18d4e47ce163fbdd9b3ca7767fff2588122906285f6fcc8a5",
    "9df0e90c78c022213a0a996f01e54aa6b7203220949dae54ae309d456ab9e4b0",
    "f682a7ce87172a7b8cad695b79f3a215c19b7ee6c32904dbce7cfdc7a01c2ce3"
  ],
  "app/athlete/meals/page.tsx": [
    "d903e910dc49451f6d3969feecec83cfed87a8f1bcf5f794713c501e6eeff35d",
    "39d6a150d94e71eb3473fbb26308b96c1865de7b8cbf6a66a087ad02df5623a4",
    "19918675b1d31710fbbfccb183eefb8acac0f4268b4e694d2cf2b3dc1db621ff",
    "bfb86dd898568fbcabbf1a551f062fc68391ff274ea0c10f8c050346001556f0",
    "c3a77c47aa81d2c3c471e5e8092a46fbbe661cfdd5772ee9998972e4ab980bba",
    "0fc0dc7d7bc03de7bae5f7217e2fd9b4768e2bda45a056512f6f4f768a92b98f",
    "cf02ee289880c5efc0a92dff4ab55a4098e2a1f8ac4f628669faaba7b4f43251",
    "07afa8466e577ddf52dcd13d80fbe1ca5457c56cf06df22d5b835d5002aac8bf",
    "b24496f612214ae3e9b4a26cf16daab5c70113d1f5805c1e8b5a692d7b0a7d60",
    "173c3b1ec9b93f677ff278060a90c8a9debfb306f28c1c819f4881b48b1b7ed1",
    "4d01709fcd599118652e3b27bd0ca97c802f832183d01f76a034755f2bc62fa3",
    "a9662919e582f1b17a65a35d011825a25f9cb021832ba68a4fe4d3814946c03b",
    "fe35f2cd190692abb48b1d9408bf9ff6d0110aa98101eb8b50104f561c0abe6d",
    "47e62d9558d25434dcf5fccf7c0dd89b1900f27ef2def017d65eb0cd55f76abb",
    "3ae2f4a03db011b04005764d92c87cf01eefac1333ff44a36f82b9ebb3cd3221",
    "a7729bc27c401cbe0b5f1d7b43c2bbdfc602a3bc0f5914ae1ab01c869e2b706b",
    "75fd4221110a4bdc353707c470f10529c79f68f4274839b0ec1cdf42081a944e",
    "c11fb7c12fa6951cffada08d5fca4dc44c7a19462087d2408e1debed036389a7",
    "9801f416326930f51efde66e0b1b3f535b007c0a053187771ae7852cc963b879",
    "7fd4c1672923cc630693257b69ddc1ab41bd5c2ac38d36b0190ace6c0c3a8c21",
    "1456f6a2647c49f31b23594b781c26b999d9ccebc8fb95c90b5049a4fb11cdb5",
    "4ab12c79cf7acafa0ed63521d6e041e26b65288f47efae7da4c7bcfd4f27555d",
    "2c3f691212a9ddeca6f9773cd4fd63907744591dfa37d4aaa4e9baf6241a265c",
    "7c12bdd5ae43d2ef87dcd65e4189d6df713a99a788d8e8268b55400a492d3f34",
    "465e42fee34705ea279e12a27a37a7674c5ab2a7d0f90ad1c1e734fe8deb5efa",
    "340fe79d1954e67450d3a27a1ff494dc689d99cb01c34f03215a36cc95d2b85e",
    "a5ed667fd0e7386b9745a285d0cbee3ba9b2fcfdfbef8a3fa4e40e89645ff523",
    "e64d905b8e630daf6db170fde970783a6a5c15d9f014230444ee02018bbb213e",
    "1882e063b06b0919905b34b0f2bedd5bc7fb527d8bee62f6c4391adf08a6d559",
    "0ff35c6de9d50eb03bd6ad93885cbf12b2cd9ff3cb0c9cca6722ccfbe1240650",
    "2ad2ccdd6cee521e2c68bcac16029b15c3951b1c453df16de6237d6b48f12a20",
    "2458309689c1dd5e6963da77d60f068f335a9a21e7842cfbad9870a0c95add83",
    "5066839b84d4ac25fb3154f53dfb3b65c64b2728bdfc17657851b7975c9bb983",
    "92ad6ef56f881e3ff2a1f66a299fa0ac34f186839e4c409fd600a95eefcbb230",
    "e07dd45d96b329c631d604bd8228472bae8df64d9caa444187a3cacb3c88747b",
    "ba3e6ad79045c085216faa9c2b85c239ab2059cbaac1dec1bee8599a2738b369",
    "64ddda39326134ba73eeaa23621c9f97b7dec303171c7f5939482f9a424c9cd5",
    "80b351c56a8bf1c44c5a50ab773ae0ecb0a5f0e3b6b488d1bfc2fe154ee22c3e"
  ],
  "app/athlete/onboarding/page.tsx": [
    "cdbdba2743bce217e309ab6b54d00ca47ba7d6613616b783081812ce27a3139c",
    "dac5572c89d88f64a04a02ea9081fb98643e90c7f7cfc77a7805594e9c363092",
    "bad633949b2d13181760e837a86c1d03495cfa3a43d65f437d63991f3e8efc26",
    "f6db23bb9be3a5ca584737450277be738c84069d45f65880890eed4c450c1852",
    "dd4cb68fa1b3283b7cd2f1446d3d777226f6585d04d64522698bf613ea787509",
    "5a113de83d5ea4b9eceac5551060be50083726ab278aff1c50c2167280d8a3ea",
    "378984bd54bb9f39ef17b5ae8f63a78388efc2e58e536d6835c6e66c31a69786",
    "b708f8351dc18c709f11739b444cce0ef9406b319ffc120cb4a1c376e9cdb78a",
    "ac66fe2865c46ca9267e49237ac000c9ab12ef56068605831ab6aef917c846c5",
    "920595eaec9f1b0b9ad6f8c997a50c59368fafa66899e070daac7567213458ca",
    "67ff724828d0a0ea737ceb6b4d77e64b832252d005ce1ce1ee63ad3acda88be5",
    "f2bcb591f22707cc495994086768b8d0e8c3fe30f98c93409cce28baa65b9402",
    "15dd4658ac244c1c7cb833becef646831a1b93defcb96ea9abc24495fd879617",
    "bcb9ce54e253d55a21c8244f373cb29176b4c740ed261c83a9490b4efa7ecad7",
    "ff6f424d2e5b2eedff570ffb17ad288bfb1c8b9b8d7d290d7ea114959c8993e0",
    "4d01709fcd599118652e3b27bd0ca97c802f832183d01f76a034755f2bc62fa3",
    "0e39c6cc035e7283a54492a234dc99387c3734d9d91358af5be5a39db69056ef",
    "a344aad2dc40373d9e1918f9bd941b979c88da18badc206bbe0c42fe4fd1b9b6",
    "a2a40455bbe57d8ab38f47aa0e826a79ff3cf8da85eed8b27ab90a582a82a8f6",
    "b10c78e3390ee8b92b722f1fe035fb735bde8f46b9771ebd8efb7686304142ac",
    "d11f7ef6326a4d9fe1200972838a5695127cd76c1b23d5f9f7f713e318392775",
    "4b7bc3f2fb2d3f40fea72e9f42ce028fb726f91df83b83e85a0a84e1516887c8",
    "a1c44d47a5e3fe935ae2318262eab0868eb676438dfd90551a351cf7e2c3df88",
    "9a8ebe87f43fc3ef4dc0b98990e9d98ee0a8d91311523948c4393111f90cfe63",
    "9ad06c0d279052d42e58b66af612574c8b0df208ee6de8da6b272f4c526476ca",
    "f327090a7c98668a64557a49d47ba82eb3f6b7386108d6cd6f5f0927f0780bc0",
    "98ecb945b9f5cac5040efead446c3732b5ad94cc3e09bcdea8db723a302719cf",
    "39bae1afc21316d1077db5be6f56d229c9c9fad14e0d1ed1cdc367e156b0c53d",
    "ac129a90b1aa73de08ef4ec58442f8e95a465c4791ca183f4e1604a558227aec",
    "18dd4701a696fd19eecf17b03291f5865369d99dfff83df2c2f37492872251c6",
    "6268b287147ae705da5b9ed6465e37d182f09834617381ff962c5e9b09979260",
    "2dc1db61f3167073cabf12b7493ad3568f47c197063cd5a48aa26547b6506e15",
    "73a7b1dbe9ea061de8f5b07168277046fe36a34e42c35b0c3dd8d729379eb511",
    "112bea4e2a0fe3806d8777153a878ac63b562f73f815b43fb0840325ef28cecb",
    "ed4c3d72179bf79f595c5aba91c42b8c3d2fe8eed7e64a563de27d22006cbf5c",
    "99993c1536cecb2cea8663fa5eadf105650ed633f644a7b7c04bbefb5579852b",
    "47e62d9558d25434dcf5fccf7c0dd89b1900f27ef2def017d65eb0cd55f76abb",
    "3e2bcea2f1bac2dc25c500df826beb0505d7584375778cf514dd5bf606e17afa",
    "135ca24cb0e03a22ca01ac735d99af471a59e3b8522b8364837c0d2da4cf7dc0",
    "41f42737fcc02abeffd4f1f9c61b4ccfcf234f2a9b8391baf0b0bc3d44c37d3a",
    "020c1c83954052f36c5c0c03f5a4243c60505abc5816a32c1ce91f52873a9d03",
    "dedd0dab20a04d749bca783dc58330b0658ece25f24a8e24ae205db6c47ae466",
    "552f76aa481ae26c96945fe0d23cee6d1286240d7281b36c26f4891013ff31be",
    "d22b05b80551b84c93b568ee644e43cc3375521e996b8369c546895e1b49265c",
    "fe328d752160a89c353b6dd8e2595c939211c8a8e8894531477d5e9782dbd605"
  ],
  "app/athlete/payment-required/page.tsx": [
    "4d01709fcd599118652e3b27bd0ca97c802f832183d01f76a034755f2bc62fa3",
    "47e62d9558d25434dcf5fccf7c0dd89b1900f27ef2def017d65eb0cd55f76abb",
    "936c9f34ec4fa491a5d9cf77bcca52d34419edc33efc3bc44fa6e4bb4e3bb326"
  ],
  "app/athlete/profile/page.tsx": [
    "97072a9ad123113032ce2b11be0456776a3c656359c0681a5071f093afdc77e5",
    "9e7744b1d5770a84679ee76ceb5377cad7d61743d10098e88860b724f8c3d021",
    "b50e7ab8ae171a49823f0f5d1a62d4c5e3a1465dd1dafbafb1fdcf023c496097",
    "81a8b11737f48a1cefcaebdddcd1c0f12968010aab576d1fc3b91038b6f3f842",
    "85480a68f64d64894441e31a59fcaceeb0603261ab1ed206ba875c23ef8e3ff9",
    "51f7bad507d0a6d050fdc6959c755dcf0d58ee56c8296134d9fc60ba431c5abc",
    "bdb34eac138861e4c7da54c97d33a6990692d084c439d3b5a12848270478f8df",
    "a5893b0bec64ab36fb7e356b46885f89713c496f54c490906071ea201022dac1",
    "94345a295fb470c8bb2f6148c18f68764b763de95105bd66da46679e4f6bc191",
    "1e372241be5de5d2752ee83b106a43c6faf3a41b62426d80d2b91648c4bf0e50",
    "18d5edfeda1c3f804b73574952efbf4bae66029251bb122d869f32bf327e38de",
    "6e9b6a407388906e1d70309f36d6729dc6ab528a43baac4a2d6c986358372b2a",
    "622628adbbcb7ef9ab25862e11e1424586ee13f57e10d7bce1f190df30659e0f",
    "b8c1b33f712d1d777d34b368dd1444b5c8fbbda058a136c72f00184750a8a738",
    "ce92762a557df71020478b54b85d413500d3b2b278b70fc9c24f0a4b26af64ca",
    "cfd228e7a2e8801753e62de91cd1ec28968f653c251b3fcae9029a5b42e1c436",
    "1b6ab52ed651fef73304f83e4244ec38322671273f203ee9d96adab9eaa03361",
    "7032d4445dc931ae19be89b242b862a2a28960a2c9dcca4deab8818f3399e8a7",
    "9b5596b95464b8801abe0a92eecc8788bb68fb046502c05c83adaffa889f0cec",
    "84a4fb6e2dd678760e2de055dfdf0a063b0cd00a6a6d528ce8831cf591c5aed0",
    "e38d2361392155d18546ff1c833cad5f8cb85b822450d18a0d956bbb299f2080",
    "6720e66e5e7796aef9045318fc745973265d4a6a7beab00e389cff76d97aef8e",
    "cefa9e55de571bfb84d77dc835f9cd0faee5f6dd056c5d3fb0e22ab6302dd891",
    "3f3f6ec03f5acd9acf5f2b9457d07ad0a003a5904af0771103d69b56ae5371ed",
    "dfff2d45c8973aa3dbeecdd46b11633dc651a884f9a803fc44e34e4a25b9d97f",
    "996422fb8140b4c3d0b0f3b3089aacf6eea0347596787948edba1ec6a5807ba2",
    "4d61edc2d72feb2ce5b9b64093dcdaf8c9097eefb6057c53935e7025ca5fbbcd",
    "7d0a3d761c70a78ede66d20adcd5b9cae56048343d58fa38356d9eb82c19a7b0",
    "e855c37e8fee5742a652a78b34eb9f4eb9fb7ada53a2139e03ea8d4df8a5ed53",
    "6730803258f0cd759c409b4f92c229185ead91603f12e53016bc3d0b19aedb94",
    "54f9cd247f1f496b26c4365d9983e1d8d44c54a6de956925bfb7baa7da69ace7",
    "e7ecfa878334ec98d44fbf261c035b206db50a6442cb03ace77ec51b8f9171cf",
    "fbac6c3e8b90a19c6db67564fda20c3514e76faec10cc1c8d98e59ce1524f089",
    "8679885c2ab3edc71a1b4e509862320ce860b866b2a0463cae02d971e4f58798",
    "3913cf5de0d9308a1dda7c6998d7bfd110f532ca820b06986cbde4a5beb957ad",
    "be73661cb77165712882e698b94dc78477359d8fafed1e27fa39806579d09d52",
    "cfa8a935ac61b441e289aa8ce961db2d91ebb052727da5bfbbf4bbb34970e897",
    "59edca7d7bf841c5cf6678d348dab6f1f3ba3ca34d021ded4e9c840a8482224f",
    "fd48d79130b6ac548f03cf090f5ad9e96f13714f4a1dcf458960ea222875ae2b",
    "10ca1ec00e199d1aa5cb3d078b2ba2b3bf22e17a03347b7e06f0701a282773ab",
    "0726c7f8a6efc8379161c67807629117353d540f6b144f06b01617b64cb91bef",
    "a0fa9e80399ebeccb9a542ba6fe18a30bb4e464e753c77f856110af3e00082b4",
    "1860ca1e5d136b881341a2a5637f39466d21a0819f5fb7282bf3df92bea902ff",
    "0ee10a6ccb49c453b7b2715f27cac771327c7b3a4298c6cc9ae369d24ba3b3d1",
    "44e161b12747fed9065528a5095307efc467d2dd1af642fff4439d00eca49718",
    "957711732d2e57384c23071e0978ad949d247fb79252bef524364decc3a09114",
    "f0f0cefee51a6c9d31906cbc3dedb418056e96b2626092bad98eb51f83b2f13e",
    "4d01709fcd599118652e3b27bd0ca97c802f832183d01f76a034755f2bc62fa3",
    "070870c3f4d729c6b30ec0337d08756ff60a26d7f55ac96011a6ba194d6753b9",
    "326f33e81ed197d69c3eb8d2eb8fb4bf0263fe0e6024c945a7a8e93aa8d07326",
    "3b58ba08773f4bed326badfc55475c0d0c4a8f0262d9fc610cfefb2310c85dcd",
    "b5df9fe44dc41864d3d6bfc3d022e3e7246d95739325b1bab90977005f33f081",
    "60a204a565b467da0147f15a2ef636eb6d96e30dc7ab68d5c1e4bb826d93854d",
    "ae861a50592cc9c1e9fa7e52db2b0008f9bf3d3f8d3535df21fb825dbdf52b02",
    "fc0bd1ab1a922e6dccaafd418dec89c8e21b3e968bcf4e8f080559a6ec6d075a",
    "030841cc29c7906b2c7a854bbda8c18a99d63c0dc17a1d0798ac0e1288e5fafa",
    "617188a2b18b0cdd40a3526ece6fb8565eded83205210fe54f43eb1f72135c13",
    "992ee283a3e761bf9cf825b858ddc2e040af38b730d076dc797fec22410d9b48",
    "c37bc1b4a3f48dfd9da0b4bc263e9555c192fee02b9b199ed317ff479f2bcfe5",
    "56a311a4fef7e0e3b592419a24d02f385cece074290d90bed65fb6822288f87e",
    "32cc60fe355514da839fb14b5b75570b43c38bcb04b4079cf89677eeb74a8831",
    "cb749ee70ad46dd96a59b6c919721da7ff403a23e6bd36aa67ed2aec009275ee",
    "c4a183179284e1f265877305a4666fe0d79d2257f90eb5a68a9e7ba5f023f3c5",
    "39df8d0b65deb3cc5cb8498989ef4e3d0552c397b1d103138b2132d4e9bde5a5",
    "06b874a1361cbeed61b51a31a563414d89e5ca7c3808285facfb97c41725cac4",
    "c12562dc83355d8b694d86f7f0e16bcb6b304cc85b0adfa0fb5d40482991beb0",
    "6783ae7b968ef2d36d36dbbc36e825e74c9d89013dc09b7112e3168ddbb44079",
    "60b54882429690dda0d937e6ed652288a3fd315e7cb4517d4a70868e541947c2",
    "68e7a69974a641064a6a5ae8b1a00997939a325ec585a49e9fe82b386a21726a",
    "1b06573ef060b737cd362cfd80ada0daa1af17efa4ddccb8c9e3096b63208dd1",
    "896a435da3a5bd1267232fc4860560c53f46de35ba2eb6e7243c9aab5d5a9599",
    "59d7ab141f4d1621db12996e86107579f7eb6f9911255c7a63e4391cd34598d7",
    "3cb688bc0911d4074304395c6cf38948f24ce272c975446c29989f0971109d39",
    "440d6b98fb99c8b88bac3a73c4f75c4194f2ebe3892882de272c59a47e3849c7"
  ],
  "app/athlete/progress/page.tsx": [
    "5f64ff3e34c3d6f9d3ad650dda56182c7cfa31fb27473c9384697f41fe7be023",
    "732d12ebcf04a7987109624413434ac4a253998da9ea21d125a557242ad2c3de",
    "5a82ed521a3757a064fefb585f6a76ae92125cfcc206358cd21e0e7b784dcca0",
    "606aff14d0b5a21b4c317dda597b7b4f432cb088def1d4370c7dd02091b13d00",
    "841ebf72161799d65645654c3a88f776e01ec0be5a763c9ed782e2f6ffb6fd7f",
    "aa0c58c710af72c339886d976af6b580976ec16dce4e29183fb21dca2341361f",
    "1843e6a84f82c83d478de9c1351ba7a2b3ebc4d790e7de7a9659f7188bc9aac0",
    "dcc0ae8bf9085a07b37641dc58b554c4356a5d8c13eea75fd334d8472dee6a85",
    "ef10d5d976916e42d061aa5ace86d20a578c49bb4d02cc4a83a6b0b974243c48",
    "556771f076cd63ff187f238bb9f1fb8399ac070103d258079820a83b7ccbf63a",
    "7cb7ebb3bc17fa1889922e9521af4254a144fe91e8fb226b1c168e1e5f5dab2c",
    "9ed2f09fa78547502777e975bf3298ae5fca5277ad7c0c4ca1f107b7e49f912f",
    "acb7aa4a605b277d2bc864fd39c87d4f38e0a1fe4faf9db3965c4e4118ca9dd2",
    "c60ad395f956f970f43b45b950c381db8108ca2064e11748e72262d8c2ab46b0",
    "b1d0c8ca6779a715669f2546ef2dcdd4e7b5bd76524faeb924c74d890de69c40",
    "1989558b903e1b0514a009b670e034685dc89c823e9699ff7575ac9de198d6c9",
    "08d916efdcbf9b02a155be6e117fb34cd062bb1affa659bef81d746c04e22865",
    "9037ab8b116345ad8af439530f817878927919232a47db147acf1ae1b411b78d",
    "31c523c4c47f5d874061a7a67602b33de4438b879884d7840cb80d0b67c72b4f",
    "b192dca1b5539806761cff3d12f719e7ee7d8351247cb4c400f397de2afcb630",
    "a294e8158af5d5d8caaf6cc589716e1f80664c9d2150aba649a230de0e512cde",
    "8bda4e6543bdf788e49b8820ab27d36458cae709038ed66fa52618404d531438",
    "e7436d697e04dfca512b3624a41870ebfbf525917da03fcfe7dec0508a3731ed",
    "b3b3b04ce69a7f728719a2b2d7232f701494c05754508c5b8b953f268d032a57",
    "a2e05ba77221c5e55bd5db400fe54fd8bbc6c3008842195487e60cb4d0a4cdc8",
    "5236987fa6c2ce757652ce3d6fd9fb2636e04dbdc855e1e678d70eb8f9a48865",
    "79edb007f2f5364e673470b02a76f55e9f769347a66cb890cf292d5c7de1fcb4",
    "9e377305865d709740415a3e51c356773612156eb4acc7460bbac1663f810991",
    "403b0718d6fccdf15931459575ccfd7371b9412ff39f3205da42654090ef282d",
    "99793290ac2ac822bb0557fe058dc2bda4b1fe748b6cc0b4dd41e13f62260f57",
    "5c6856c35d0749bb0e62d4cbe0ed2ef482b5677c3e6c36b5d3ad12e5962dabec",
    "ef016a3491c1e3428af324f94398cc8a140c98edde1f1df7e1428a0e9768d2fd",
    "04f34098143eab707334f5f06e4c28a6cfb44bc6f877763dc21d1fde024b2ad9",
    "eb0f1f245cda8f6d333fb49929aa30c457409b9c1dd95505db3355634f4de409",
    "2cadaf524f11d33b3a73c178797ef061e97e33030733cdf60b2d22f06216af41",
    "165ea113d146fc64da3c2494236fac3c09d9174e58a34197c387cbee623d0e63",
    "5c571dbcd894fe9ab00f3f4cd52af74d14f61102398a5c034b8279b7a154c6b7",
    "12c6855bc41e3621ba784ca5c20ce7f7a1a55dc890360fa65eae7febde0bff69",
    "d7e3ce31183f423f9cda767b49824f5fc5992f2e91decfbdf4ccc55d9ba5dc44",
    "52cbcb400ac166ca4cd713ac189f0b5dec8b93e0434a15aaabae7782060ae919",
    "ebd0c21cfdcab0d8128a35232e5500eb60047a032eb57394e8e123821c44923e",
    "93ff69b300c72f83ef8dce62c6fe344e6a2746a8a70383fa4ddc85ee8b48176b",
    "d8804c266ddf8683f7a8272f6d84d356f3bbf058d473178f3b3d77cce1194198",
    "11be2c3b98a933bbe2f3fc2d9cda8839e0c5a1c46760c93fc921f1d7a3315f6f",
    "822c17652d54d23f113fa83570b005a57989b24662ecdb5fc3819e56e75a1d81",
    "1b813d799a34bbab0c4c029a046aca4c6584a09d9b0b67a6b87aaa4edd38d4f5",
    "6e97f156cd33bfd91d26b07d82aa15160c0339f8b009c180d1095dc7a181f16c",
    "1f5c2a58f0eafe2d7539476369e6fe72a16a1c8a1871e65f0278413dcc75c6a2",
    "4ad56cf0d18586689737a21930122dbb1c65fb8573fc3eeaec3c1cf6bb20c8ae",
    "d39a2a44db44435df04271c7539cf682c89b5a2c2d4f201ae204502de37481c9",
    "138aca77c4163e31fbbc602c1eece71f4eab82ea84fc26d9f02fc04439874e37",
    "b690279037405c8ddb0d07eb44f6a9a590a72f05bf5df01df0c6dce2afc4a4f0",
    "52c3c0ee8241e6d3e0711aa4d1a34fcf9f18e3a92fbb3b95edf8cecf7c777598",
    "41948c38421d58ebcf7eeea8376e47c507472fbf5797779fe7a478b394f0abf9",
    "0d0b59ac8cd710e4f42f02fb381663daeb14b9c1d7f15427028b7f0b6a45e22d",
    "c85cd936cc9639a5fcbaee0e20e2b48faeb41d5b66b8510f6a530ba580d57228",
    "6bbe725c41b470a2abe045761e609dd826870a976a3b50b0b7a25c39005f39dc",
    "f5ed203d0a3d577629eb40b1223fe79f193591f7ae9bcee1af637fdcf2457444",
    "008172a7bcf6c4cff959b51d013ffa0ceebcdddd50241f7b9f7aedd3da389f2a",
    "659fdf822bdf5f7a6ff8e978f925c907ea4db627a18ac4086834e62987a50e8a",
    "991ffc06338d2cdf4c84be2d5845f0f2ce717be3997c5ff4f2fa9e0c34d5d974"
  ],
  "app/athlete/resources/page.tsx": [],
  "app/athlete/supplements/page.tsx": [
    "d903e910dc49451f6d3969feecec83cfed87a8f1bcf5f794713c501e6eeff35d",
    "8b9e068065e00a5c2ebcd53f0e10cd9108b7b8eaeb7744e9dd5546ade0296665",
    "9f95ce20cc60b4afbf1b01ad2dedb7b5eaad357822ce736a1b37bbab9cc3b703",
    "618a8ccbc2d13d59d3954763394e88d8859d52df5b32d99a86e00f02be7511ea",
    "7feceeaf74c226e8785eff6c390c536f2d68bd0dd04f526fff0abd8b0f6b8f15",
    "bfb86dd898568fbcabbf1a551f062fc68391ff274ea0c10f8c050346001556f0",
    "65a8d58fa375cb7c2a6dec27db9043ad514e9dfe73632677e0258d798acf8fd5",
    "ad7b09da0581cd4b8b7a45e18c9ef82ea5bb0d345148026c17a0d7fc66b697a4",
    "3d6f0baee17dbc5c0b973484ede10ef372cd02acf933ce848566b2ebde190b85",
    "cf02ee289880c5efc0a92dff4ab55a4098e2a1f8ac4f628669faaba7b4f43251",
    "5a95aba050bf05ca42c39e293e7a20d96f0e421dcf092580244808128809501c",
    "4d01709fcd599118652e3b27bd0ca97c802f832183d01f76a034755f2bc62fa3",
    "0ea60199030c3a796bca49a2c0d6bc5d7f45665c6adb6eb81474bcf4f923dbe0",
    "47e62d9558d25434dcf5fccf7c0dd89b1900f27ef2def017d65eb0cd55f76abb",
    "9a71cfa2739e979e5edcb82a1f20cfbd7d84a9cf3a528972e3792060da32d273",
    "a90877e596eea45e5bfe4edeb62df411c01d84dc2b636a220dcf0b9d044bb652",
    "a8baef342654e9efe63d7d58d366b2b079fc8022e0208574f6a5246c757eb9bd",
    "b07088b19288bf89b2c78a005d7bacf215cb17936227cae01057deaa5d4126ff",
    "f6dbde5d60dad7b88bfc46cd26782a7069808724bb1d16804be15f4efbc3e817",
    "40b1977e1dc159fc0a85ad2244aa2fbef6d5eda14ecb47b55787f15ff4e71fb7",
    "2923e48fbb12c78b168c78d1a10c66dc7e57a18f0293e2b9b47332a13bfb82f9",
    "9ccec7701c4d303467348a4424202e3aa4cf6afb406df281856235e8dea93cba",
    "b1bab09914e0eb67abdb00218b5a61962f3c92e75477472b0ecbb9e4a7e0dea6",
    "d03043dec884837a086ab86f07d8c9e26a18ce9da3551fa52fd6d8d60b47d986",
    "8bb8c658ea237407f030ce4b405dbe373760bd8d6e6a0bcf5c6e9639386ac35f",
    "81a92138b8f4e06cdbb020f5ee62b3b13905cc1d8910118391fa4584acafb4d9",
    "d6dc0de93d0ceb8945a2e9c18c707ab2fbb02a35f02a13d9e361f12ad7bdce5f",
    "f176f9f779a6cedcc2ba00fc725ce9050523f5c12be75cc3aa81ed28aad6ba59",
    "fd7b9cc55a238f69cb5a70e6d8a76659720c8b0769ac24cc5e019a1e0f920ca8",
    "c626b01d717863a227938b0c70184cb33653f8121c7c9b028bfbf895f56c85ce",
    "afa953772bd1e2af095ffbd93f80dcf487f8c3623c095fc6864588a320898fd2",
    "142c5d9b722c76b4e3a2d8f4947ba84eb631316631aa4fb4c62e86621cadddaa",
    "ac4e59562548212b7d00b9813385c35b04f73efdf89e75cce55ea82839518618",
    "c240aec52fc25f0e7b015564bf78ae0fd2c1404993e3d47a48467ab3e375131b",
    "ce59ea32b98f49a373b7e54b9bbf6da0977d4eca1e778f95dbcf1c1eb8b6b88d",
    "3c2da9d6396ff8155202842f88a5e902cc3cbf6b7763828c63fd8397304bec6e",
    "54a03fd71b21e55044426675d0a2a4cd35821ec5533e4ffa644d7402478455e8",
    "24ca3f8e3cdab71837c1a1a33437734bc81d09a9ed8c51180b2a5161934660af",
    "dbdf9625ce2a7d6110215c9f1832370d8ae5e7cd3a81f11849ae8c4361f392d6"
  ],
  "app/athlete/challenge/intake/page.tsx": [
    "4d01709fcd599118652e3b27bd0ca97c802f832183d01f76a034755f2bc62fa3",
    "6118c4dab351cf43696ff5c2c2e4704bc473203fff0524b12eaddd45f9c79d91",
    "6783ae7b968ef2d36d36dbbc36e825e74c9d89013dc09b7112e3168ddbb44079",
    "0eb14178c20c2c5f8d9d06519225b93ead2bfe1a85ddd68e5b783140f7bff87f",
    "2b212d780e0bfc0aaeb36ccd02e77c19fdb8662a1394736dfb84b934eada8ef1",
    "d70fa766507cc3a12d3b0e2e6ea61ce8655b5b55d375fe4ce634e7f26bbde6a9",
    "2d4c4a9af4a9477c917a87c6c532ea81ca6c7439948863baa71e9af70991598c",
    "c15ecc4b967e8b102def1fe31edbbb0bf50ff2089be25a9f6556d5436e3e758b",
    "ee70818ce669e079c358191244112b97c3e95790ddf0df8109ba650a8cf529f7"
  ],
  "app/athlete/meals/history/page.tsx": [
    "40bc87a977d309a629d56426a7398c0c293c47a1f423c10b79662563ca535bf0",
    "b810b0a8bcdfb98130d5c040b24d321ccabf00c3a58b8a96d7fff6cf2a1bbbfe",
    "17e1dfdf0c87a326230c3d33a1c9ad955cf0bddbecf2cf1389e9454f65d047fe",
    "48a545fbed042da24ef75f8fa3715c3dbc730cca0d30c7a020d209696193c8f4",
    "e2d9bc91f36e80426affb72e87d9e22dce9c954c911a07f27040f24496248df7",
    "489a4a1e5aa5bafe665a49fb6cff25a4564a9b7bf37fbfc1dd8ee6c4dd77f694",
    "a49e1fe61530fabb9acf629c477535a66f26a453eb9cd690f8709f16b2af54b6",
    "05fd106046e0c6e83b25a8cdeb932f5f4e0ab9840e3129de6d87ea786aaa9b7c",
    "d7c757e3866132ffc2a13f120c8f1462a94eba821aa008c679c2983946cc4051",
    "0d348f8410d79f714110ab8f9e03944477e36e993ace52ea38b35c2291a0768d",
    "a36e61216c9ee72ab6dd58e573981c58cacfdd497ca5f428c2663afee551f27b",
    "a9012afd5e9101ceb80fedcdb6c40f8036be6f96dd5cec0507927df4e6c55373",
    "4ea81c28e9118fb614bc7e46bdf4234d5a29141e2fbd171236922ed95ad82559",
    "5c3974484ccec66f52e8eac76825f82b06c419b290f400945d656dabd91db042",
    "5b0bffd699e0a874535a7c05fe08553e9af1f18da14ab014f73d766fe06e0327",
    "5d888b1e9d238306d5a257815e039196582a79b95d8e3b9427ba413a3dee03d8",
    "cf0bc08b3d05224a5dad3739aded819ca9d413afd9f48d187a3cc532b5e0a7f9",
    "4f558784b50b5b7b5e079dd795539c57c764e40d8bf565d02847d1f72d2d1dc7",
    "bd7a254d70a17e5032505d16606ab73951e4f2debea2fe875ab2a2faf8746f92",
    "b80802dcc2377288450903fc038920b2ee6382a1204e9d9a32ea346666a0ff1d",
    "31a165030eebfa39b926cb090734bbc63517eb4d597d0fdf3b863eb32ab09179",
    "78a91c98fcc7c3c8d889a07e2dfc61bbc3fd8f12d00a3504824711f227ded0cb",
    "dfb36fe08ab6c99bad7b9bcd8d1608b53ae1fe6a49cfc497907053f9156ef247",
    "4bae15590807086c306919cb77716533c755448d65024f340992e44be97f1246",
    "f0d97eaf531dae11860e8de94a6a687dc0f8bcf42981ff5e33c3b1b4490de720",
    "f427d558c0e33ca819936e4175b4ac84f40b4235776da5eeac79c0636454d8cb",
    "2cfb401b725ba8f2da62c8d4e88deee0471357695f761071b61a347de336b8e3",
    "e61a2e3afe98ee1d9a4f2cdb4edb14170a8f819542bbdabedd3b1ace7cb13257",
    "51b137b433aaec9a53445d7a1b89b9bb13e02982c30fc4c8eac399231fd5e575",
    "526412d7362cc6a535a18f7f5fe43c481fe942f6e26f61a2e7badc60d47194b8",
    "d497f97c44eec7c80adedff0995ef5c67277bda3fb48ea2cdf0e6f5f8dd560da",
    "361e97d56b2aaef221399a7092c764c68f8e5d2bca1324f5017bf4162f3121b9",
    "679db280022cc95987c5e7953123fb43fee723183871052fab190048e1091b90",
    "47e62d9558d25434dcf5fccf7c0dd89b1900f27ef2def017d65eb0cd55f76abb",
    "4904824e93b1d81f33af892f0458d1c92ccb3017574a2f79334ec09efa0c04c5",
    "0b90609bb67db4f519008db4e5a17cc050b15ecbf44bb20b8fe639f8c3eb57c0",
    "665cf25a195733fb4182f3818185fc6650314cc9a1fdc783a975f4da1c133ddf",
    "56cde51b1b62190ba0096e682a62071da1be3915dd03fd5b2cfeab415efc78ec",
    "37a602ae63ce9395a1cabee5f178dea02084cf506cee54a9e129bcd9f0879b3d",
    "d1c9991f44de878461aa4a74ce1049806bce504578681108ee81b11f45aaffa1",
    "26bd84002f784864d20727744a7c8d765d2a47a412476d07c188bd24ed82a039",
    "4bc8ef0d9baa4a78d5e236d5d0b744592528b82c0a7477161281f79581254631",
    "07dc8e9c99a8eba71bfa6e34e8c235c9f6f958f89617c2675dc87b278eb52d7c",
    "4ab8d3f287b98a4f086ed8f0fa08fe0ddec39abea4be458cea89443fc32e5cae",
    "26fb426835f87098331d23ce93182ec639e7ec0fefb127f3f6603e50931636d7",
    "1d33fb2f03e1f9b4484a0d27ae2dab078b6e5162b8ea8d0f502762353ddfb83e",
    "4c292d9b78d952ba0fc01fdaf4f0ab8074e48be4d130918e20af548d64247faa",
    "fade418d12815c6de8636d0e335b6c966bd4bbc35c3d8d933015748540572b38",
    "b8944319bf433c69968fd4a66a613ffe265d9c37a5e5ec95cf86533762467fd2",
    "b71be5bad090fde3409d74aca07b42a7017b489a47c504340351c17826bed7f8",
    "e9ec3a1263a8cd2af81a442ef443a3f4513e3688f9e48da7b278845942967b59",
    "9801f416326930f51efde66e0b1b3f535b007c0a053187771ae7852cc963b879",
    "7fd4c1672923cc630693257b69ddc1ab41bd5c2ac38d36b0190ace6c0c3a8c21",
    "1456f6a2647c49f31b23594b781c26b999d9ccebc8fb95c90b5049a4fb11cdb5",
    "4ab12c79cf7acafa0ed63521d6e041e26b65288f47efae7da4c7bcfd4f27555d",
    "eeba23ff7e0ca7eaa6573d2185ffdaacdf1d9af8623e58a270d4eb3d669689f0",
    "def7be2797e30c1800ee207791fb2cb6601172ffe09d04513b886474732c7eae",
    "f44e46de02289076b524de345fc6cadb89339be7574d07ab61a5f1b5135d85bb",
    "97a90fa283160c9ed56c3152c43c38e2daee3a781340ade36979f20723c9c78d",
    "de95ebd9b86494a0286fba52d28918faee5f5de7b93a6a326ac38196f3431c66",
    "fab29cd746f135f385624d184ff0df0eed60570e17423822c39e2bbd1277c65f",
    "6783ae7b968ef2d36d36dbbc36e825e74c9d89013dc09b7112e3168ddbb44079",
    "0fb015de90051ed9d07672778c80279af9f30ba46aeac9f1c631de8b48cce8fd",
    "df1e773e723c3b3752193f5555af8c2a74ce406401eca8aace913fc943e1c615",
    "2fde3fced1734f4c0e4eb98dfd36e2466f53968070a00716d1c2a7b5ff7e1238",
    "6ad21f9d2ea182f9fe66f7791944c3bfa4eb4281c1609ca95e82a89c65e6a413",
    "648161fc2ebe57a9a14ed041538b46100b5cddeadd8f0589a3b1bd74f4a5ade5",
    "9cf0d187d448799637f3d3005bc82ecff90c2852b9a46a4b708467cc68f53187",
    "96f67248339d00c40152783f23687997f00423ec721505a3ab59fa605bed809e",
    "a1e8435f0d0722b2bba797ed8f64a2f5bbf5ad9cc0c9bc43652001eb20c1f8e9",
    "da5957491ec049a6633204a26df3cff308c93b9bdc3ebc822106a04df886fb4c",
    "740c9b3edfed2cbc70bbe2291788188413ab7b7ea65801f8d0a490702159ab8b",
    "5d0a4c7e93fcaf6fdfac1b622710631af42577f86aa2febbc91d674b4699dcbd"
  ],
  "app/athlete/meals/saved/page.tsx": [
    "a575c0084f15b7cc4c172cecc1f7d983a4bcfeb6d0d825e3fb231eaf5118507d",
    "24fb25ea5f6e8b217b641a7be229166978dc7cc360e1cd2dd318b80bd0273812",
    "10d097f77393b2397509035c75ec70594ea4bfa5916351b57a1d6816c388c37d",
    "6bbae81a4f7199c3ec7f6a57369295855f82fa8234cd054b94525ef046417996",
    "c230d642274f48fda397a96ddae0b788047b7b4b6304efb326ffd7a4056ea0dc",
    "47e62d9558d25434dcf5fccf7c0dd89b1900f27ef2def017d65eb0cd55f76abb",
    "f50818c150b5deba1373462a5e350911ac1d3e2a7ca2b3ade3a27db57e9a9bb3",
    "b8944319bf433c69968fd4a66a613ffe265d9c37a5e5ec95cf86533762467fd2",
    "7a10d7765010af5a0437c7aa84acf3dcdd03fc44a608e7d8eecb48a2852a8fc0",
    "8cf14017030734ad620982d3d2d80caa8c2826ccb859d12ecfd2caa3222633a2",
    "4c4f28a0fc9a4f2950029d5207744506cb1a6c2a836be46bdd126cf6ff507309",
    "6783ae7b968ef2d36d36dbbc36e825e74c9d89013dc09b7112e3168ddbb44079",
    "1eadc994859d0d194f5a974be55f6f3559ad3fd81391338fabbe172c12737aef",
    "e54b13508f0fb9eb7445a6d0a62e008a37efe2c46a1b545e3d728205be24ec76",
    "5fe17dd4ee1a7bd429a40bce339fcaa9b24669ac2757a1b69c0e13644b62d28d",
    "e5380e30b35855b76946fa6caa32413d1fd707d83343fb938e8526564d578247",
    "ac71b76ac43b7984fab96a6d684014a3668dfd9448282885658a63d36d790e70"
  ],
  "app/athlete/resources/[slug]/page.tsx": [],
  "components/ResourceLibraryClient.tsx": [
    "919ea213ebcf8ae5e9297eac85aab20ec4f536d6154528cf5806f8aaf9463eaf",
    "84773d80a0c29bc06b4995b64b7c72105b21c44ad145c549ba3fff265a7e580f",
    "10eac883af6d663c8d6b0500cd8c05457f37e1f918f4f3bf9f0bb199a9c859e8",
    "cc14c4aa375accb8e9862af995c1446fb81b0031d226c0f59e20ccd7af572b32",
    "289f8640414fad654f5fa8221347154dcefa7271d88582181a30192794d166c0",
    "7093fda846e50b267da144f7b3683ee1dd8838506939f6052b7370dd01fa2ad0",
    "4d01709fcd599118652e3b27bd0ca97c802f832183d01f76a034755f2bc62fa3",
    "77e4ca9b0d125b1e9e000a67b0afa48124fb491c94f3c3b8c388116dcf12c274",
    "f1af9a4d6117823003c08ca684f8d03d6449062c13f7be7ccfa03f4c7c6af559"
  ],
  "components/ResourceArticleClient.tsx": [
    "84773d80a0c29bc06b4995b64b7c72105b21c44ad145c549ba3fff265a7e580f",
    "627f972e2a2e7a35a6efe94264c2784eebf45a414d1e68a951193afd3deb26de",
    "88c7fdeca856a2ffa7ffcaa37f5721b6b193777bbb7ce9b8ebfcb3c639cfa2e6",
    "7093fda846e50b267da144f7b3683ee1dd8838506939f6052b7370dd01fa2ad0",
    "28bae6bdc63d01c2e9235bca912558286b5184cbadb9eff64da888110ae049cc",
    "b34174713b9796e001ca8bf2bdc39a9075070e6393f7fa515b726489d272ce0f",
    "a9347c50430fb5947a6d022b1ae4dcfc5f961af3fd9a22899aff3b4437c0136b",
    "6783ae7b968ef2d36d36dbbc36e825e74c9d89013dc09b7112e3168ddbb44079"
  ],
  "components/InBodyProgressCharts.tsx": [
    "d2ce3473668eeffc6ad8d2694ed78f2f4f54a8f4db9a72ab2d6b07f665bccc84",
    "483ff1594f2f90a7e8cb4fd87589239d4f73d1668253ee04c5b3fb9835087913",
    "1854a2bba66641391f162e19a2668eb57e91ec9ebb805b874cdd9484823eff8a",
    "165f539e6b1e0828f6a93206f75a2b1dad6d8d34f3ad16dd536d2523b82689c4",
    "69eb6e67196ae2c0c3cb3ff27ba48a62e7e2246b2a80551fd242d13d515b0088",
    "1e561a58bff635cb5eef64d0bb9e66e536a719b05500584e43e6306ec3c4f1e1",
    "3e103a1db0618187dc01d2d6e2f711c8cc387cd3c6b1cb40d880ce01a995e8e3",
    "cdc7f0d1156e71be7852f084fa340ed02183fe39f0d557d4b25e7adeccf4ea8b",
    "bb05bdbc1947ea651d480f45aa808463baad38d2ed9277d1cab607fda3cf0d12",
    "23d99088e8bc0ef8cd9c5bec5e7b1de9806c669cf152d3df6b971a858d5f6d42",
    "e63342ed365950fffe356996bf2655084a299daed662d912627fcf6cdbc2ad37",
    "27f8cb2ab17ff9b9b52f8aa726f566236fd0265943b0697dde92f553ce43bc8c",
    "35456e0e263295203fb2ae17fe8e5435b20c788af6602c1c83ad2f112ec6d0e9",
    "3bbd7addde21720913923fdf63d9a5bb8bf12ffb0330df84b9ee5d42ecc63d11",
    "3004a7829ae15c483bf12323e7ff512afe51abda6afe2255d20cade4d91984cc",
    "3fa0ac3ba11e1eceed87e0d3de031d3840dbf1503c6dd13755fe234eddd5467a",
    "c07d8f054a1fbf18fc92aff1f82ef0abdfc67bb7f76fdd76343173e2d8b1db28",
    "cf76b9c3abc63c6aa0235e62d857da2a51ae0c03ca996d5619972f7ee5e379ff",
    "872715c1a9992d831045e898e6d60c53eb13a29898aacd804147d5c6382e19a1",
    "185f23e66edd1d4aa1e2bf52255da65c3d372ab5b7465dc914245ebca03d6f3c",
    "21679570e0ae5aacdbd411516751b86367c39c92f86a201f62729b4093fe523f",
    "7c31cb06c34fd85266839029346919e5c93c8157b8bed0235b1db0abca928d4f"
  ]
}
function destinationAttributes(text,file){
 const sf=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),printer=ts.createPrinter({removeComments:true}),attributes=[];
 const names=new Set(['href','src','type','name','multiple','readOnly','autoComplete','target']);
 function print(n){const result=ts.transform(n,[context=>{function visit(x){if(ts.isParenthesizedExpression(x))return ts.visitNode(x.expression,visit);if(ts.isStringLiteral(x))return ts.factory.createStringLiteral(x.text);return ts.visitEachChild(x,visit,context)}return x=>ts.visitNode(x,visit)}]);const text=printer.printNode(ts.EmitHint.Unspecified,result.transformed[0],sf);result.dispose();return text}
 function visit(n){if(ts.isJsxAttribute(n)&&names.has(n.name.getText(sf)))attributes.push([n.name.getText(sf),n.initializer?print(n.initializer):true]);ts.forEachChild(n,visit)}visit(sf);return attributes;
}
const destinationExpected={
  "app/athlete/layout.tsx": [],
  "app/athlete/page.tsx": [],
  "app/athlete/biometrics/page.tsx": [
    "cd8e83b77c65033c1214f8ff86c9c41e1dc880b80ea0fdbbe2b357313ca2ea4d",
    "b027865f94fb65de2f77999a4de5a3a9fa4e1e28b89a911330a38ef7814a181b",
    "6df1da88b38b1cd5d9af4c215eb11493875cd90912919a8c8c1f6c4349bb51df",
    "6df1da88b38b1cd5d9af4c215eb11493875cd90912919a8c8c1f6c4349bb51df",
    "c334cf276ab16c273201827d710a5715e22796e9a65036f35c98cf83a2c04d94",
    "8d88907e9b45c5d42e1c0a9d47ee630eeeaea3e81fb15173711e26e4dab46884",
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01",
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01",
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01",
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01"
  ],
  "app/athlete/challenge/page.tsx": [],
  "app/athlete/dashboard/layout.tsx": [],
  "app/athlete/fuel-journal/page.tsx": [],
  "app/athlete/hydration/page.tsx": [
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01"
  ],
  "app/athlete/meal-assistant/page.tsx": [],
  "app/athlete/meals/page.tsx": [
    "dc78d850c88c88e545e6555e753734f9f4a5f76efb7c0e55f72f1e60f4050c3a",
    "6df1da88b38b1cd5d9af4c215eb11493875cd90912919a8c8c1f6c4349bb51df",
    "6df1da88b38b1cd5d9af4c215eb11493875cd90912919a8c8c1f6c4349bb51df",
    "b5ca8682893787c84f46ffaf3f8e83dc8f19943cd66d3243ecb2bcdb3f50454a",
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01",
    "79271af1f26064b17c581809805bced04396ac87d5391437c9fbc5bc44d62ecc",
    "b5ca8682893787c84f46ffaf3f8e83dc8f19943cd66d3243ecb2bcdb3f50454a"
  ],
  "app/athlete/onboarding/page.tsx": [
    "b5ca8682893787c84f46ffaf3f8e83dc8f19943cd66d3243ecb2bcdb3f50454a",
    "b5ca8682893787c84f46ffaf3f8e83dc8f19943cd66d3243ecb2bcdb3f50454a",
    "8d88907e9b45c5d42e1c0a9d47ee630eeeaea3e81fb15173711e26e4dab46884",
    "dbe63f7fd7201eb28e7cc2c227eb8ee10850ad743b3651e26d1feeb043d09e7e",
    "e495b23191b77fc6ea079aa235fbd20ab4a04651b90bb41ae531e1b334a6c6b9",
    "79271af1f26064b17c581809805bced04396ac87d5391437c9fbc5bc44d62ecc",
    "e495b23191b77fc6ea079aa235fbd20ab4a04651b90bb41ae531e1b334a6c6b9",
    "e495b23191b77fc6ea079aa235fbd20ab4a04651b90bb41ae531e1b334a6c6b9",
    "b5ca8682893787c84f46ffaf3f8e83dc8f19943cd66d3243ecb2bcdb3f50454a",
    "cd8e83b77c65033c1214f8ff86c9c41e1dc880b80ea0fdbbe2b357313ca2ea4d",
    "b027865f94fb65de2f77999a4de5a3a9fa4e1e28b89a911330a38ef7814a181b",
    "6df1da88b38b1cd5d9af4c215eb11493875cd90912919a8c8c1f6c4349bb51df",
    "6df1da88b38b1cd5d9af4c215eb11493875cd90912919a8c8c1f6c4349bb51df",
    "b5ca8682893787c84f46ffaf3f8e83dc8f19943cd66d3243ecb2bcdb3f50454a",
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01",
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01",
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01",
    "b5ca8682893787c84f46ffaf3f8e83dc8f19943cd66d3243ecb2bcdb3f50454a",
    "b5ca8682893787c84f46ffaf3f8e83dc8f19943cd66d3243ecb2bcdb3f50454a",
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01",
    "b5ca8682893787c84f46ffaf3f8e83dc8f19943cd66d3243ecb2bcdb3f50454a",
    "8d88907e9b45c5d42e1c0a9d47ee630eeeaea3e81fb15173711e26e4dab46884",
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01",
    "b5ca8682893787c84f46ffaf3f8e83dc8f19943cd66d3243ecb2bcdb3f50454a",
    "e495b23191b77fc6ea079aa235fbd20ab4a04651b90bb41ae531e1b334a6c6b9",
    "e495b23191b77fc6ea079aa235fbd20ab4a04651b90bb41ae531e1b334a6c6b9",
    "b5ca8682893787c84f46ffaf3f8e83dc8f19943cd66d3243ecb2bcdb3f50454a",
    "b5ca8682893787c84f46ffaf3f8e83dc8f19943cd66d3243ecb2bcdb3f50454a",
    "b5ca8682893787c84f46ffaf3f8e83dc8f19943cd66d3243ecb2bcdb3f50454a"
  ],
  "app/athlete/payment-required/page.tsx": [
    "92777f60ff23fa40a0ab49df1dc4bc082848af23576548c5ddd757b22061dcb3"
  ],
  "app/athlete/profile/page.tsx": [
    "e495b23191b77fc6ea079aa235fbd20ab4a04651b90bb41ae531e1b334a6c6b9",
    "dbe63f7fd7201eb28e7cc2c227eb8ee10850ad743b3651e26d1feeb043d09e7e",
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01",
    "e495b23191b77fc6ea079aa235fbd20ab4a04651b90bb41ae531e1b334a6c6b9",
    "e495b23191b77fc6ea079aa235fbd20ab4a04651b90bb41ae531e1b334a6c6b9",
    "e495b23191b77fc6ea079aa235fbd20ab4a04651b90bb41ae531e1b334a6c6b9",
    "e495b23191b77fc6ea079aa235fbd20ab4a04651b90bb41ae531e1b334a6c6b9",
    "8d88907e9b45c5d42e1c0a9d47ee630eeeaea3e81fb15173711e26e4dab46884",
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01",
    "3292cc17bac441b03f431c3474d66dc2e506848be05c5447348b058b2f519a2f"
  ],
  "app/athlete/progress/page.tsx": [],
  "app/athlete/resources/page.tsx": [],
  "app/athlete/supplements/page.tsx": [
    "b6dadcdb3ac37259eb5af441edc3b2c784c960ded7f3a1a9c83e57a393476997",
    "b027865f94fb65de2f77999a4de5a3a9fa4e1e28b89a911330a38ef7814a181b",
    "b6dadcdb3ac37259eb5af441edc3b2c784c960ded7f3a1a9c83e57a393476997",
    "b027865f94fb65de2f77999a4de5a3a9fa4e1e28b89a911330a38ef7814a181b",
    "f0464d0423bf4f5a793232525074bc1c215ce8e31440735afe66f7400eec8ce5",
    "b027865f94fb65de2f77999a4de5a3a9fa4e1e28b89a911330a38ef7814a181b"
  ],
  "app/athlete/challenge/intake/page.tsx": [
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01",
    "79271af1f26064b17c581809805bced04396ac87d5391437c9fbc5bc44d62ecc",
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01",
    "79271af1f26064b17c581809805bced04396ac87d5391437c9fbc5bc44d62ecc",
    "8d88907e9b45c5d42e1c0a9d47ee630eeeaea3e81fb15173711e26e4dab46884",
    "79271af1f26064b17c581809805bced04396ac87d5391437c9fbc5bc44d62ecc",
    "79271af1f26064b17c581809805bced04396ac87d5391437c9fbc5bc44d62ecc"
  ],
  "app/athlete/meals/history/page.tsx": [
    "e495b23191b77fc6ea079aa235fbd20ab4a04651b90bb41ae531e1b334a6c6b9",
    "e495b23191b77fc6ea079aa235fbd20ab4a04651b90bb41ae531e1b334a6c6b9",
    "b5ca8682893787c84f46ffaf3f8e83dc8f19943cd66d3243ecb2bcdb3f50454a",
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01",
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01",
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01",
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01",
    "9809e576521b91775db05d2566b009e2973d02c3a60114c67912b45eeb3f78a3",
    "e495b23191b77fc6ea079aa235fbd20ab4a04651b90bb41ae531e1b334a6c6b9",
    "8d88907e9b45c5d42e1c0a9d47ee630eeeaea3e81fb15173711e26e4dab46884",
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01"
  ],
  "app/athlete/meals/saved/page.tsx": [
    "2869493d6401212243e14d05e02969af498a6bb0e4560643950d4ee14479bd01"
  ],
  "app/athlete/resources/[slug]/page.tsx": [],
  "components/ResourceLibraryClient.tsx": [
    "216f18a570559c22ae720b46dd1b7d83e432ffb0958335db34aa6c09ccf5de70",
    "77e107291456b25c28b8d0dc776fde602869e5729b211f10cbe9a41e29a5856b"
  ],
  "components/ResourceArticleClient.tsx": [
    "747cc053cc201815267d4ef1925d4ad0d66abd97ac120b0e4a4dcf1707b147a4"
  ],
  "components/InBodyProgressCharts.tsx": []
}

const checks = [], failures = []
function check(name, condition, detail = '') {
  checks.push({name, pass:Boolean(condition), detail})
  if (!condition) failures.push({name, detail})
  console.log((condition ? 'PASS ' : 'FAIL ') + name + (!condition && detail ? ': ' + detail : ''))
}
const baselineArg = process.argv.find(x => x.startsWith('--baseline='))
const baseline = baselineArg ? JSON.parse(fs.readFileSync(baselineArg.slice(11), 'utf8')) : null
let totals = {files:0, functions:0, eventHandlers:0, fieldBindings:0, queryExpressions:0, hooks:0, routes:16}
function approvedBaseline(p, file) {
  if (file === 'app/athlete/challenge/page.tsx') {
    const event = p.events.find(e => e[0] === 'onClick' && e[1] === '{() => router.push("/athlete/dashboard")}')
    p.events.push(event)
    p.events.sort((a,b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
  }
  return p
}
for (const [file, contracts] of Object.entries(expected)) {
  const text = source(file)
  const ast = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  check(file + ' parses', ast.parseDiagnostics.length === 0)
  const p = project(text, file)
  for (const [category, digest] of Object.entries(contracts)) check(file + ' preserves ' + category, hash(p[category]) === digest, 'Semantic fingerprint differs; review business changes, not JSX style whitespace')
  if (baseline) {
    check(file + ' exists in supplied original baseline', typeof baseline[file] === 'string')
    if (typeof baseline[file] === 'string') {
      const original = approvedBaseline(project(baseline[file], file), file)
      for (const category of Object.keys(contracts)) check(file + ' deep baseline ' + category, JSON.stringify(p[category]) === JSON.stringify(original[category]), 'Original-source semantic projection differs')
    }
  }
  totals.files++;totals.functions+=p.controllers.length;totals.eventHandlers+=p.events.length;totals.fieldBindings+=p.bindings.length;totals.queryExpressions+=p.queries.length;totals.hooks+=p.hooks.length
}

let inlineRenderExpressions=0
for(const [file,required] of Object.entries(renderDataExpected)){
 const actual=new Set(dataExpressions(source(file),file).map(hash))
 const missing=required.filter(digest=>!actual.has(digest))
 check(file+' preserves inline data expressions and render guards',missing.length===0,missing.length+' original data expressions missing')
 inlineRenderExpressions+=required.length
}
console.log('Original inline render-data expressions preserved: '+inlineRenderExpressions)

let originalDestinationAttributes=0
for(const [file,required] of Object.entries(destinationExpected)){
 const actual=destinationAttributes(source(file),file).map(hash)
 const remaining=[...actual]
 const missing=required.filter(digest=>{const i=remaining.indexOf(digest);if(i===-1)return true;remaining.splice(i,1);return false})
 check(file+' preserves original destinations and native-control attributes',missing.length===0,missing.length+' original attributes missing')
 originalDestinationAttributes+=required.length
}
console.log('Original destination/native-control attributes preserved: '+originalDestinationAttributes)
const views = [
  'app/athlete/meals/page.tsx','app/athlete/meals/history/page.tsx','app/athlete/meals/saved/page.tsx',
  'app/athlete/meal-assistant/page.tsx','app/athlete/hydration/page.tsx','app/athlete/fuel-journal/page.tsx',
  'app/athlete/progress/page.tsx','app/athlete/biometrics/page.tsx','app/athlete/supplements/page.tsx',
  'app/athlete/profile/page.tsx','app/athlete/onboarding/page.tsx','app/athlete/payment-required/page.tsx',
  'app/athlete/challenge/page.tsx','app/athlete/challenge/intake/page.tsx',
  'components/ResourceLibraryClient.tsx','components/ResourceArticleClient.tsx',
]
for (const file of views) {
  const text=source(file), ast=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
  const shells=[],headings=[],darkImports=[]
  function walk(n) {
    if (ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)) {
      const tag=n.tagName.getText(ast)
      if(tag==='main')shells.push(n)
      if(tag==='h1')headings.push(n)
    }
    if(ts.isImportDeclaration(n)&&/^@\/components\/ui(?:$|\/index$)/.test(n.moduleSpecifier.text))darkImports.push(n.moduleSpecifier.text)
    ts.forEachChild(n,walk)
  }
  walk(ast)
  check(file+' uses athlete-scoped UI',text.includes("@/components/athlete-ui")&&darkImports.length===0)
  check(file+' has explicit light Geist shell in every main branch',shells.length>0&&shells.every(n=>n.attributes.getText(ast).includes('athletePageStyle')&&n.attributes.getText(ast).includes('bg-[#f6f7fa]')))
  check(file+' has heavy responsive title',headings.some(n=>/font-(black|extrabold)/.test(n.attributes.getText(ast))&&/text-\[(32px|2rem)\]/.test(n.attributes.getText(ast))&&/sm:text-5xl/.test(n.attributes.getText(ast))))
  check(file+' excludes legacy dark page surfaces',!/(?:^|[\s"'`])bg-slate-(?:800|900|950)(?:[\s"'`]|$)/.test(text))
}
const ui=source('components/athlete-ui.tsx')
check('Athlete UI explicitly uses real Geist CSS variable',ui.includes("fontFamily: 'var(--font-geist-sans), sans-serif'")&&ui.includes("colorScheme: 'light'"))
check('Athlete primary action is lime with dark text',/primary:\s*['"]bg-\[#AAFF00\] text-slate-950/.test(ui))
check('Athlete controls have 44px targets and visible focus',ui.includes('min-h-11')&&ui.includes('focus-visible:ring-2'))
check('Athlete cards are white and visibly separated',ui.includes('border-slate-200 bg-white'))
check('Resources server wrapper resolves light library child',source('app/athlete/resources/page.tsx').includes('<ResourceLibraryClient'))
check('Resource article wrapper resolves light article child without changing auth queries',source('app/athlete/resources/[slug]/page.tsx').includes('<ResourceArticleClient'))
check('Athlete chart explicitly opts into light appearance',/<InBodyProgressCharts[^>]*appearance="light"/.test(source('app/athlete/biometrics/page.tsx')))
const chartText=source('components/InBodyProgressCharts.tsx')
check('Shared chart default remains dark',/appearance\s*=\s*['"]dark['"]/.test(chartText))
check('Shared chart compact default unchanged',/compact\s*=\s*false/.test(chartText))

const chartAst=ts.createSourceFile('chart.tsx',chartText,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
let lightTokens,metricAlias
function findChartTokens(n){if(ts.isVariableDeclaration(n)&&n.name.getText(chartAst)==='LIGHT_METRIC_STYLES')lightTokens=n.initializer;if(ts.isVariableDeclaration(n)&&n.name.getText(chartAst)==='metrics')metricAlias=n.initializer;ts.forEachChild(n,findChartTokens)}findChartTokens(chartAst)
check('Chart light tokens cannot override data keys or improvement formulas',lightTokens&&ts.isObjectLiteralExpression(lightTokens)&&lightTokens.properties.every(p=>ts.isPropertyAssignment(p)&&ts.isObjectLiteralExpression(p.initializer)&&p.initializer.properties.map(v=>v.name?.getText(chartAst)).sort().join(',')==='color,tailwindBg,tailwindText'))
const aliasText=metricAlias?ts.createPrinter({removeComments:true}).printNode(ts.EmitHint.Unspecified,metricAlias,chartAst):''
check('Chart light metric alias only merges scoped presentation tokens',aliasText==='light ? METRICS.map(metric => ({ ...metric, ...LIGHT_METRIC_STYLES[metric.key] })) : METRICS')
const coachChart=source('app/coach/athlete/[id]/page.tsx')
check('Coach chart does not opt into athlete light',!/<InBodyProgressCharts[^>]*appearance=['"]light['"]/.test(coachChart))
function descendants(directory) {return fs.readdirSync(directory,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?descendants(path.join(directory,entry.name)):entry.name.endsWith('.tsx')?[path.join(directory,entry.name)]:[])}
for(const role of ['coach','admin']){
 const consumers=descendants(path.join(root,'app',role)).filter(file=>/ResourceLibraryClient|ResourceArticleClient/.test(fs.readFileSync(file,'utf8')))
 check('Athlete resource clients are not used by '+role,consumers.length===0,consumers.join(', '))
}
// This child previously remained pale/24px on the new white profile card.
const notifications=source('components/PushNotificationManager.tsx'),profile=source('app/athlete/profile/page.tsx')
check('Profile opts into a scoped light notification toggle',/<PushNotificationToggle[^>]*appearance="light"/.test(profile),'Shared child must be completed; do not silence this by recoloring all consumers')
check('Notification toggle provides dark-default compatibility',/function PushNotificationToggle[\s\S]*?appearance\s*=\s*['"]dark['"]/.test(notifications))
check('Notification light toggle has accessible switch semantics and 44px target',/function PushNotificationToggle[\s\S]*?role="switch"/.test(notifications)&&/function PushNotificationToggle[\s\S]*?(?:min-h-11|min-h-\[44px\])/.test(notifications))
const runChart=text=>{
 const out=ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,esModuleInterop:true}})
 const module={exports:{}}
 vm.runInNewContext(out.outputText,{module,exports:module.exports,require:id=>{if(!['react','react/jsx-runtime'].includes(id))throw Error('Unexpected offline chart dependency '+id);return require(id)},console})
 return module.exports.default
}
const Chart=runChart(chartText)
const sampleScans=[{"scan_date":"2026-10-01","weight_lbs":180,"fat_free_mass_lbs":140,"body_fat_mass_lbs":40,"percent_body_fat":22.2,"skeletal_muscle_mass_lbs":72},{"scan_date":"2026-11-01","weight_lbs":178,"fat_free_mass_lbs":141,"body_fat_mass_lbs":37,"percent_body_fat":20.8,"skeletal_muscle_mass_lbs":73}]
const normalizeMarkup=html=>html.replaceAll('<section>','<div>').replaceAll('</section>','</div>').replace(/\s(?:role|aria-[\w-]+)="[^"]*"/g,'')
for(const compact of [false,true])for(const count of [0,1,2]){
 const props={scans:sampleScans.slice(0,count),compact}
 const omitted=renderToStaticMarkup(React.createElement(Chart,props)),dark=renderToStaticMarkup(React.createElement(Chart,{...props,appearance:'dark'}))
 check('Actual chart dark default equals explicit dark '+compact+':'+count,omitted===dark)
 check('Actual chart preserves pre-rollout dark markup '+compact+':'+count,hash(normalizeMarkup(omitted))===darkSnapshots[compact+':'+count],'Only semantic ARIA attributes/root section tag are excluded')
 const light=renderToStaticMarkup(React.createElement(Chart,{...props,appearance:'light'}))
 check('Actual chart light is opt-in '+compact+':'+count,light!==dark&&light.includes('border-slate-200'))
}
// Projection self-tests: prevent a guardrail that accidentally drops controller,
// query, handler or field-value mutations. Pure CSS changes are intentionally OK.
const representative=source('app/athlete/meals/page.tsx')
check('Guardrail detects query mutations',hash(project(representative,'probe'))!==hash(project(representative.replace(".from('athletes')",".from('WRONG_SCOPE')"),'probe')))
check('Guardrail detects event-handler mutations',hash(project('function X(){return <button onClick={()=>save(1)}/>}', 'probe'))!==hash(project('function X(){return <button onClick={()=>save(2)}/>}', 'probe')))
check('Guardrail detects business-binding mutations',hash(project('function X(){return <input value={form.weight}/>}', 'probe'))!==hash(project('function X(){return <input value={form.height}/>}', 'probe')))
check('Guardrail permits JSX style expressions to change',hash(project('function X(){return <main style={{color:"red"}} className="a"/>}', 'probe'))===hash(project('function X(){return <main style={{color:"blue"}} className="b"/>}', 'probe')))
console.log('\nCoverage: '+JSON.stringify(totals))
console.log(checks.length+' assertions; '+failures.length+' failures'+(baseline?' (deep external baseline enabled)':' (self-contained committed contracts)'))
if(process.argv.includes('--json'))console.log(JSON.stringify({totals,assertions:checks.length,failures},null,2))
if(failures.length)process.exitCode=1
