const licences = {
  'CC0 1.0': 'https://creativecommons.org/publicdomain/zero/1.0/',
  'Public domain': 'https://creativecommons.org/publicdomain/mark/1.0/',
  'CC BY 2.0': 'https://creativecommons.org/licenses/by/2.0/',
  'CC BY 2.5': 'https://creativecommons.org/licenses/by/2.5/',
  'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/',
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
}

export const licenceUrl = (licence) => licences[licence]

const commons = (file) => `https://commons.wikimedia.org/wiki/File:${file}`

export const hero = {
  author: 'Colin McMurry (colin_420)',
  licence: 'CC0 1.0',
  source: commons('Spicy_Peppers_(Unsplash).jpg'),
}

export const photos = [
  {
    photo: 'non-la',
    author: 'Daderot',
    licence: 'CC0 1.0',
    source: commons('Hat,_Dao_Quan_Trang,_Yen_Bai,_1999,_two_palm_leaves_and_rattan_-_Vietnamese_Women%27s_Museum_-_Hanoi,_Vietnam_-_DSC04001.JPG'),
  },
  { photo: 'am-tra', author: 'Gisela Francisco', licence: 'CC BY 3.0', source: commons('Asian_styled_teapot_and_cups.jpg') },
  { photo: 'phin-ca-phe', author: 'Andy Li (Onthewings)', licence: 'CC0 1.0', source: commons('Vietnamese_Hot_Drip_Coffee_-_The_Big_Bowl.jpg') },
  { photo: 'gio-may', author: 'Annie Spratt (anniespratt)', licence: 'CC0 1.0', source: commons('Annie_Spratt_2016-08-15_(Unsplash).jpg') },
  { photo: 'binh-gom', author: 'Jessica Ruscello (jruscello)', licence: 'CC0 1.0', source: commons('Large_ceramic_bottles_(Unsplash).jpg') },
  { photo: 'tai-nghe', author: 'Corey Blaz (blazphoto)', licence: 'CC0 1.0', source: commons('Headphones_on_wood_in_black_and_white_(Unsplash).jpg') },
  { photo: 'giay-da', author: 'photostockeditor', licence: 'CC0 1.0', source: commons('Photostockeditor_2015_(Unsplash).jpg') },
  { photo: 'sen-da', author: 'Silvia Agrasar (sagrapo)', licence: 'CC0 1.0', source: commons('Cactus_1_(Unsplash).jpg') },
  { photo: 'mat-ong', author: 'Chinh Le Duc (mero_dnt)', licence: 'CC0 1.0', source: commons('Chinh_Le_Duc_2017-05-20_(Unsplash).jpg') },
  { photo: 'but-may', author: 'Álvaro Serrano (alvaroserrano)', licence: 'CC0 1.0', source: commons('%C3%81lvaro_Serrano_2016_(Unsplash).jpg') },
  { photo: 'tui-da', author: 'Harsh Jadav', licence: 'CC0 1.0', source: commons('Leather_duffel_bag_on_the_ground.jpg') },
  { photo: 'kinh-mat', author: 'GianCarlo Greco (giancarlo)', licence: 'CC0 1.0', source: commons('Reflection_in_sunglasses_(Unsplash).jpg') },
  { photo: 'dau-tay', author: 'Eduardo Sánchez (eduardoequis)', licence: 'CC0 1.0', source: commons('Box_of_Strawberries_(Unsplash).jpg') },
  { photo: 'ca-phe-hat', author: 'Daniel Ruswick (danielruswick)', licence: 'CC0 1.0', source: commons('Roasted_coffee_beans_(Unsplash).jpg') },
  { photo: 'tieu-den', author: 'Misterneedlemouse', licence: 'CC0 1.0', source: commons('Tellicherry_Black_Peppercorns.jpg') },
  { photo: 'ot', author: 'Peter Hershey (peterhershey)', licence: 'CC0 1.0', source: commons('Spicy_Chili_Peppers_(Unsplash).jpg') },
  { photo: 'coc-su', author: 'Alexandru Stavrică (alexandru_stavrica)', licence: 'CC0 1.0', source: commons('Bucharest_mug_(Unsplash).jpg') },
  {
    photo: 'xa-phong',
    author: 'Malene Thyssen, simplified by HLHJ',
    licence: 'CC BY 2.5',
    source: commons('Handmade_soap_cropped_and_simplified.jpg'),
  },
]
