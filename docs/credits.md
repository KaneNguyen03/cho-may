# Credits

Every photograph and font the site serves, with its author, licence and source. The site shows the same list at `/vi/credits` and `/en/credits`, linked from the footer of every page. The photographs of the look study have their own list in [`design/looks/CREDITS.md`](../design/looks/CREDITS.md).

## The photograph at the top of the home page

| File | Shows | Author | Licence | Source |
|---|---|---|---|---|
| `public/hero-cho.jpg` | Market stall with chillies and limes | Colin McMurry (colin_420) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Spicy_Peppers_(Unsplash).jpg), first published on [Unsplash](https://unsplash.com/photos/aVpCEGVJK0w) |

`public/hero-cho.jpg` is a byte-for-byte copy of `design/looks/img/hero-cho.jpg`: downloaded from Wikimedia Commons on 2026-12-17, cropped and resized to 1280 px wide and re-compressed as JPEG. Its Commons page, read again on 2026-12-18, gives CC0 1.0 and dates the photograph's publication on Unsplash to 2016-02-10, before Unsplash stopped using CC0 on 2017-06-05.

## Catalogue photographs

One photograph per product, 48 in all. Each is served as `public/catalog/<photo>-400.webp` and `public/catalog/<photo>-800.webp`. `scripts/images/cut.mjs` downloads it from Wikimedia Commons, takes the square that [`seed/photos.mjs`](../seed/photos.mjs) names (or, where it names none, the square that `sharp` finds around the subject), cuts it to 800 and 400 px WebP of at most 120,000 bytes each and drops its metadata. Nothing else is changed. A test fails when this table and `seed/photos.mjs` disagree; the `credits` guard fails when a file has no row or a row has no file.

The files were downloaded on 2026-12-25. Licences are as each file's Commons page gave them that day, and no page asks for more than its licence: 46 are CC0 1.0, two are CC BY. Every Unsplash photograph here was published there before Unsplash stopped using CC0 on 2017-06-05, as Commons records. Each photograph was looked at before it was used, the electronics at 1280 px, for brand marks and recognisable faces; where the frame held a label or a museum's number, the square leaves it out (`co-trang-diem`, `hop-son-mai`, `non-la`). A photograph that is replaced gets a new name, because browsers keep a catalogue file for 30 days: `vong-tay-bac`, whose bangles carried the museum's inventory numbers in ink, was replaced by `vong-tay-cham` on 2026-12-25.

Eight photographs, by Daderot, show objects in the Vietnamese Women's Museum in Hanoi. Product names, prices, places and descriptions on the site are invented for the demo and say nothing about the objects or people in the original photographs.

| Photo | Shows | Author | Licence | Source |
|---|---|---|---|---|
| `non-la` | Palm-leaf hat | Daderot | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Hat,_Dao_Quan_Trang,_Yen_Bai,_1999,_two_palm_leaves_and_rattan_-_Vietnamese_Women%27s_Museum_-_Hanoi,_Vietnam_-_DSC04001.JPG) |
| `am-tra` | Porcelain teapot and cups | Gisela Francisco | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Asian_styled_teapot_and_cups.jpg) |
| `phin-ca-phe` | Coffee dripping from a steel phin into a glass | Andy Li (Onthewings) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Vietnamese_Hot_Drip_Coffee_-_The_Big_Bowl.jpg) |
| `gio-may` | Wicker basket of apples | Annie Spratt (anniespratt) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Annie_Spratt_2016-08-15_(Unsplash).jpg) |
| `binh-gom` | Glazed ceramic bottles | Jessica Ruscello (jruscello) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Large_ceramic_bottles_(Unsplash).jpg) |
| `tai-nghe` | Over-ear headphones | Corey Blaz (blazphoto) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Headphones_on_wood_in_black_and_white_(Unsplash).jpg) |
| `giay-da` | Black leather shoes | photostockeditor | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Photostockeditor_2015_(Unsplash).jpg) |
| `sen-da` | Succulent in a white pot | Silvia Agrasar (sagrapo) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Cactus_1_(Unsplash).jpg) |
| `mat-ong` | Jar of honey on a board | Chinh Le Duc (mero_dnt) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Chinh_Le_Duc_2017-05-20_(Unsplash).jpg) |
| `but-may` | Fountain pen on a letter | Álvaro Serrano (alvaroserrano) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:%C3%81lvaro_Serrano_2016_(Unsplash).jpg) |
| `tui-da` | Leather duffel bag | Harsh Jadav | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Leather_duffel_bag_on_the_ground.jpg) |
| `kinh-mat` | Wooden-framed sunglasses | GianCarlo Greco (giancarlo) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Reflection_in_sunglasses_(Unsplash).jpg) |
| `dau-tay` | Box of strawberries | Eduardo Sánchez (eduardoequis) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Box_of_Strawberries_(Unsplash).jpg) |
| `ca-phe-hat` | Roasted coffee beans | Daniel Ruswick (danielruswick) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Roasted_coffee_beans_(Unsplash).jpg) |
| `tieu-den` | Black peppercorns in a stone bowl | Misterneedlemouse | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Tellicherry_Black_Peppercorns.jpg) |
| `ot` | Basket of chillies | Peter Hershey (peterhershey) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Spicy_Chili_Peppers_(Unsplash).jpg) |
| `coc-su` | Striped mug | Alexandru Stavrică (alexandru_stavrica) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Bucharest_mug_(Unsplash).jpg) |
| `xa-phong` | Bar of handmade soap | Malene Thyssen, simplified by HLHJ | [CC BY 2.5](https://creativecommons.org/licenses/by/2.5/) | [Commons](https://commons.wikimedia.org/wiki/File:Handmade_soap_cropped_and_simplified.jpg) |
| `giay-co-lung` | Brown leather chukka boots on a wooden floor | Radek Skrzypczak (radziu) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Brown_leather_boots_on_a_wood_floor_(Unsplash).jpg) |
| `vong-tay-cham` | Two engraved bangles on a stand, Thai, in a museum | Daderot | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Bracelets,_Thai,_Nghe_An,_1985_-_Vietnamese_Women%27s_Museum_-_Hanoi,_Vietnam_-_DSC04017.JPG) |
| `khan-tho-cam` | Indigo head cloth with woven red ends, Red Dao, in a museum | Daderot | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Turban,_Dao_Do,_Ha_Giang,_1995,_cotton,_embroidery_-_Vietnamese_Women%27s_Museum_-_Hanoi,_Vietnam_-_DSC03969.JPG) |
| `hu-sanh` | Brown stoneware brine jar, in a museum | Daderot | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Brine_jar,_Viet,_Ha_Tay,_1984_-_Vietnamese_Women%27s_Museum_-_Hanoi,_Vietnam_-_DSC04268.JPG) |
| `am-dong` | Copper gooseneck kettle | Athena Lam (thecupandtheroad) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Copper_tea_kettles_(Unsplash).jpg) |
| `hong-tra` | Dried black tea leaves | Oleg Guijinsky (og) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Blackened_tea_leaves_(Unsplash).jpg) |
| `dong-ho-bao-thuc` | Twin-bell alarm clock on a garden table | Szűcs László (szucslaszlo) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Alarm_clock_on_a_chair_(Unsplash).jpg) |
| `ban-phim` | Backlit mechanical keyboard | Anas Alshanti (otenteko) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Keyboard_(Unsplash).jpg) |
| `may-nghe-dia-than` | Turntable playing a record | Lee Campbell (leecampbell) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Minimal_vinyl_player_(Unsplash).jpg) |
| `den-tuong` | Wall lamp with a steel shade and a filament bulb | chuttersnap | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Flat_lampshade_(Unsplash).jpg) |
| `may-anh-phim` | Film camera with a zoom lens, from above | Jay Simmons (jaysimmons) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Camera_with_lens_on_wood_(Unsplash).jpg) |
| `luoc-go` | Curved wooden comb, Hmong, in a museum | Daderot | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Comb,_Hmong,_Lai_Chau,_2000,_wood_-_Vietnamese_Women%27s_Museum_-_Hanoi,_Vietnam_-_DSC03980.JPG) |
| `xo-muop` | Dried loofah gourd, peeled open | Fumikas Sagisavas | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Loofah_sponge_(2).jpg) |
| `co-trang-diem` | Make-up brushes in a cloth roll | freestocks.org (freestocks) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Makeup_brush_set_(Unsplash).jpg) |
| `tinh-dau` | Unlabelled bottle of oil among bay leaves | BarbariSka88 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:%D0%9B%D0%B0%D0%B2%D1%80%D0%BE%D0%B2%D0%BE%D0%B5_%D0%BC%D0%B0%D1%81%D0%BB%D0%BE.jpg) |
| `gui-may` | Rattan back basket with straps, Ba Na, in a museum | Daderot | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Basket_with_straps,_Ba-na,_Kon_Tum_-_Vietnamese_Women%27s_Museum_-_Hanoi,_Vietnam_-_DSC04252.JPG) |
| `hop-son-mai` | Round red lacquer box, in a museum | Daderot | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Gift_box_for_proposal_ritual,_Hanoi,_early_20th_century,_wood,_lacquer_-_Vietnamese_Women%27s_Museum_-_Hanoi,_Vietnam_-_DSC04342.JPG) |
| `hop-kham-trai` | Wooden box inlaid with mother-of-pearl, in a museum | Daderot | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Betel_box,_Northern_Vietnam,_1945,_wood_inlaid_with_mother_of_pearl_-_Vietnamese_Women%27s_Museum_-_Hanoi,_Vietnam_-_DSC04173.JPG) |
| `den-long-lua` | Orange silk lantern in an alley | Tj Holowaychuk (tjholowaychuk) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Orange_Asian_paper_lantern_(Unsplash).jpg) |
| `cuon-len` | Ball of yarn with crochet hooks | Olliss (fomaolea) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Knitting_needles_and_yarn_(Unsplash).jpg) |
| `so-tay-giay-nga` | Open notebook with a pencil | Jan Kahánek | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:A_notebook.jpg) |
| `but-chi-mau` | Coloured pencils in a glass | Joe Shillington (joeshillington) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Colored_Pencils_(Unsplash).jpg) |
| `but-chi-go` | Two pencils on yellow paper | Joanna Kosinska (joannakosinska) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Minimal_pencils_on_yellow_(Unsplash).jpg) |
| `phong-bi` | Envelopes tied with ribbon, with a pencil and eucalyptus | Joanna Kosinska (joannakosinska) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Envelopes_(Unsplash).jpg) |
| `so-tay-bia-vai` | Closed notebook with a pen | Thomas Martinsen (faceline) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Pen_on_a_notebook_(Unsplash).jpg) |
| `bonsai-sanh` | Ficus bonsai in a black pot | Sarah Dorweiler (sarahdorweiler) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Bonsai_in_a_white_room_(Unsplash).jpg) |
| `luoi-ho` | Snake plant in a white pot beside a bed | Mark Solarski (marksolarski) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Bed_%2B_Snake_Plant_(Unsplash).jpg) |
| `tieu-canh` | Succulent under a glass dome | Jonna Fransa (jonna_fransa) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Glass_terrarium_and_succulent_(Unsplash).jpg) |
| `trau-ba` | Heartleaf philodendron in a rattan basket | Greg Weaver (greglweaver) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Overgrown_Houseplant_(Unsplash).jpg) |
| `sen-da-ngua-van` | Zebra haworthias in terracotta pots | Noom Peerapong (imnoom) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Commons](https://commons.wikimedia.org/wiki/File:Potted_Succulents_(Unsplash).jpg) |

The two under CC BY are credited, besides, in the footer of every page, with the author and the licence, each with its link: `am-tra` (Gisela Francisco, CC BY 3.0) and `xa-phong` (Malene Thyssen, simplified by HLHJ, CC BY 2.5). Neither author asks for more than that: their pages on Commons, read on 2026-12-18 and again on 2026-12-25, carry the licence and nothing else. A test fails when the manifest names a photograph under CC BY that the footer does not credit.

`phin-ca-phe` was replaced on 2026-12-18. The first photograph was CC BY 2.0 and its author asks for a link beside the photograph wherever it is used; a footer cannot give that. The one served now is CC0 1.0, cropped so that no person is in it.

The style guide at `/styleguide` still serves fourteen of the look study's CC0 photographs from `design/looks/img`.

## Fonts

| Font | Licence | Source |
|---|---|---|
| Fraunces | [SIL Open Font License 1.1](https://openfontlicense.org/open-font-license-official-text/) | Google Fonts, downloaded at build time by `next/font` and served from the site's own origin |
| Be Vietnam Pro | [SIL Open Font License 1.1](https://openfontlicense.org/open-font-license-official-text/) | Google Fonts, downloaded at build time by `next/font` and served from the site's own origin |
