import 'fake-indexeddb/auto';
// jsdom heeft geen canvas-implementatie; tests tekenen niet.
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
