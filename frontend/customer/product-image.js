(() => {
  // SKU order matches the four model sheets and the product image migration.
  const modelCodes = [
    "AD0001 AD0002 AD0003 AD0004 AK0001 AK0002 AK0003 AM0001 AM0002 AM0003 AM0004 AM0005 AP0001 AP0002 AP0003 MD0001",
    "MD0002 MD0003 MD0004 MD0005 MD0006 MP0001 MP0002 MP0003 MP0004 NB0001 NB0002 NB0003 NB0004 NB0005 NH0001 NH0002",
    "NH0003 NT0001 NT0002 NT0003 NT0004 NT0005 NT0006 PA0001 PA0002 PC0001 PC0002 PC0003 PC0004 PF0001 PF0002 PF0003",
    "PF0004 PF0005 PF0006 PR0001 PR0002 PR0003 PS0001 PS0002 PS0003",
  ].join(" ").split(" ");
  const modelsByCode = new Map(modelCodes.map((code, index) => [code, index]));

  function productImage(product) {
    const description = product.description || "";
    const code = product.prodcode.toUpperCase();
    const specific = { AD0003: 1, AK0001: 2, AM0003: 3, PS0002: 12 };
    const families = { AD: 0, AK: 3, AM: 4, AP: 5, MD: 6, MP: 7, NH: 8, NT: 9, PA: 10, PC: 11, PF: 12, PR: 13, PS: 14 };
    const matches = [
      [/external.*drive|canvio|wd ultra/i, 0],
      [/hard drive|barracuda|bracuda|internal.*drive/i, 1],
      [/laptop|notebook|chromebook/i, 2],
      [/keyboard|\bkb\b/i, 3],
      [/mouse/i, 4],
      [/projector|\bproj\b/i, 5],
      [/monitor|display/i, 6],
      [/phone|galaxy s\d/i, 7],
      [/switch|router|ethernet/i, 8],
      [/tablet|ipad|galaxy tab/i, 9],
      [/office|\bofc\b/i, 10],
      [/desktop|tower/i, 11],
      [/windows|win7|red hat|mac os/i, 12],
      [/printer|pixma|epson/i, 13],
      [/server/i, 14],
    ];
    const suppliedModel = product.model_image == null ? NaN : Number(product.model_image);
    const model = Number.isInteger(suppliedModel) && suppliedModel >= 0 && suppliedModel < modelCodes.length
      ? suppliedModel : modelsByCode.get(code);
    const hasModel = Number.isInteger(model) && model >= 0 && model <= 56;
    const tile = hasModel ? model % 16 : product.image_tile ?? specific[code] ?? matches.find(([pattern]) => pattern.test(description))?.[1]
      ?? families[code.replace(/\d+$/, "")] ?? 15;
    const frame = document.createElement("span");
    frame.className = "shop-image";
    frame.dataset.productCode = code;
    const artwork = document.createElement("span");
    artwork.className = "shop-image-artwork";
    if (hasModel) artwork.classList.add("shop-model-sheet-" + Math.floor(model / 16));
    artwork.style.backgroundPosition = `${tile % 4 * 100 / 3}% ${Math.floor(tile / 4) * 100 / 3}%`;
    frame.setAttribute("aria-hidden", "true");
    frame.append(artwork);
    return frame;
  }

  window.HopeCustomerProductImage = productImage;
})();
