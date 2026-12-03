// The original file of each painting on upload.wikimedia.org with its pixel size. The 3D museum
// picks a thumbnail width from these (Wikimedia only serves a fixed set of widths). Paintings
// missing here fall back to the app's Special:FilePath link.
export const IMAGES: Record<string, [url: string, width: number, height: number]> = {
  "sunflowers": ["https://upload.wikimedia.org/wikipedia/commons/4/46/Vincent_Willem_van_Gogh_127.jpg", 3349, 4226],
  "great-wave": ["https://upload.wikimedia.org/wikipedia/commons/a/a5/Tsunami_by_hokusai_19th_century.jpg", 3859, 2594],
  "pearl": ["https://upload.wikimedia.org/wikipedia/commons/0/0f/1665_Girl_with_a_Pearl_Earring.jpg", 12285, 14550],
  "kiss": ["https://upload.wikimedia.org/wikipedia/commons/4/40/The_Kiss_-_Gustav_Klimt_-_Google_Cultural_Institute.jpg", 7376, 7401],
  "starry-night": ["https://upload.wikimedia.org/wikipedia/commons/e/ea/Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg", 44567, 35291],
  "wanderer": ["https://upload.wikimedia.org/wikipedia/commons/b/b9/Caspar_David_Friedrich_-_Wanderer_above_the_sea_of_fog.jpg", 2327, 2980],
  "mona-lisa": ["https://upload.wikimedia.org/wikipedia/commons/e/ec/Mona_Lisa%2C_by_Leonardo_da_Vinci%2C_from_C2RMF_retouched.jpg", 7479, 11146],
  "lilies": ["https://upload.wikimedia.org/wikipedia/commons/a/aa/Claude_Monet_-_Water_Lilies_-_1906%2C_Ryerson.jpg", 2342, 2250],
  "jatte": ["https://upload.wikimedia.org/wikipedia/commons/7/7d/A_Sunday_on_La_Grande_Jatte%2C_Georges_Seurat%2C_1884.jpg", 20000, 13313],
  "venus": ["https://upload.wikimedia.org/wikipedia/commons/0/0b/Sandro_Botticelli_-_La_nascita_di_Venere_-_Google_Art_Project_-_edited.jpg", 30000, 18840],
  "plumb-pudding": ["https://upload.wikimedia.org/wikipedia/commons/9/97/Caricature_gillray_plumpudding.jpg", 3970, 2842],
  "gargantua": ["https://upload.wikimedia.org/wikipedia/commons/1/15/Honor%C3%A9_Daumier_-_Gargantua.jpg", 3643, 2726],
  "tammany-tiger": ["https://upload.wikimedia.org/wikipedia/commons/c/c5/Nast-Tammany.jpg", 729, 489],
  "bosses-senate": ["https://upload.wikimedia.org/wikipedia/commons/e/e5/The_Bosses_of_the_Senate_by_Joseph_Keppler.jpg", 5111, 3372],
}
