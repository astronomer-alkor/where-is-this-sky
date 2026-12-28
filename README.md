# Where is this sky?

You give the page a phone photo of a starry night. It finds out which stars are in the picture and works out where on Earth the photo was taken. Everything runs in the browser, and the photo is not sent anywhere.

**[Try it](https://astronomer-alkor.github.io/where-is-this-sky/)** with your own photo or with one of three examples. English and Russian.

![Two parts of the result page: stars named over a photo, and a map with the answer and the true place](preview.jpg)

*The answer for a photo from A Coruña, Spain, was 35 km off. Yellow is the answer with its error circle, green is the place written in the file. Photo: [Bodhiria](https://commons.wikimedia.org/wiki/File:Cielo_A_Coru%C3%B1a_apag%C3%B3n.jpg), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), names and lines added.*

## How it works

1. **Which stars.** The page finds bright points in the photo and takes pairs of them. For each pair it looks over the whole sky for two stars the same distance apart. Every such guess turns the sky a certain way, and the page counts how many other points land on stars. A guess is accepted only if the chance of so many matches by luck is below 10⁻¹⁰.
2. **Which way is up.** The point straight above the camera is called the zenith. An iPhone writes its tilt into the photo file, and that gives the zenith. If there is no tilt, the page says what it found in the file instead, and you can put a line on a flat horizon: a sea, a lake or a plain. If the horizon is below the photo, you can place it there by eye. That answer is rough, and its circle is about 600 to 1,200 km in radius. I guessed that size and have not tested it.
3. **Where.** The declination of the zenith is the latitude. Its right ascension minus Greenwich sidereal time is the longitude, so the time of the photo matters: 4 minutes off is up to 111 km.

The page accounts for proper motion, precession, nutation, aberration, refraction and lens distortion. It reads the coordinates in the file only after the answer is ready, to show how far off it was. With false coordinates written into copies of 27 photos, the answers did not change.

## How accurate it is

I tried it on 27 night photos from Wikimedia Commons. I picked photos with visible stars, so this is not a success rate for any night photo.

The stars were recognised in all 27. The place came out for 12. The other 15 have neither the tilt nor a flat horizon. For those the page names the stars and shows a wide strip on the map instead of a point.

| Photo | Camera | Up from | Missed by |
|---|---|---|---|
| [Oregon, USA](https://commons.wikimedia.org/wiki/File:Stars_and_Silhouettes_of_Trees_on_the_Horizon.jpg) | iPhone 12 Pro Max | tilt | 24 km |
| [A Coruña, Spain](https://commons.wikimedia.org/wiki/File:Cielo_A_Coru%C3%B1a_apag%C3%B3n.jpg) | iPhone 16 | tilt | 35 km |
| [Schlaubetal, Germany](https://commons.wikimedia.org/wiki/File:Naturpark_Schlaubetal_lub_2025-11-22.jpg) | iPhone 13 Pro | tilt | 69 km |
| [Lipova Livada, North Macedonia](https://commons.wikimedia.org/wiki/File:%D0%9F%D0%BE%D0%B3%D0%BB%D0%B5%D0%B4_%D0%BD%D0%B0_%D0%9C%D0%BB%D0%B5%D1%87%D0%B5%D0%BD_%D0%9F%D0%B0%D1%82_%D0%BE%D0%B4_%D0%9B%D0%B8%D0%BF%D0%BE%D0%B2%D0%B0_%D0%9B%D0%B8%D0%B2%D0%B0%D0%B4%D0%B0.jpg) | iPhone 13 Pro Max | tilt | 71 km |
| [Binz, Germany](https://commons.wikimedia.org/wiki/File:Binz_2021-10_061.jpg) | iPhone 12 mini | tilt | 77 km |
| [Bangladesh](https://commons.wikimedia.org/wiki/File:Astrophotograph_with_International_Space_Station_in_it.jpg) | iPhone 16 Pro | tilt | 138 km |
| [England, comet at dusk, 2× zoom](https://commons.wikimedia.org/wiki/File:Comet_C-2023_A3_%28Tsuchinshan_-_ATLAS%29_%2854075755280%29.jpg) | iPhone 16 Pro | tilt | 220 km |
| [Alabama beach, USA](https://commons.wikimedia.org/wiki/File:Milky_Way_Galaxy_at_Beach.jpg) | OnePlus 6T | horizon | 25 km |
| [HaMakhtesh HaGadol, Israel](https://commons.wikimedia.org/wiki/File:HaMakhtesh_HaGadol_at_Night_%28Astrophotography%29.jpg) | OnePlus 12 | horizon | 31 km |
| [Uluru, Australia](https://commons.wikimedia.org/wiki/File:The_Rising_Milky_Way_over_Uluru.jpg) | Canon EOS 6D | horizon | 36 km |
| [Headlands, Michigan, USA](https://commons.wikimedia.org/wiki/File:Telescope_and_Milky_Way_at_Headlands_International_Dark_Sky_Park_MI_%2854703999687%29.jpg) | Pixel 9 Pro | horizon | 60 km |
| [Lofoten, Norway](https://commons.wikimedia.org/wiki/File:Folded_Aurora_over_Mountain.jpg) | Nikon Z 9 | horizon | 2,916 km |

- With the iPhone tilt the median miss is 71 km, the worst is 220 km (7 photos).
- With a flat horizon it is 25 to 60 km when the camera clock is right (4 photos).
- In the Lofoten photo the camera clock was 5 hours behind, and the answer landed in Siberia. The page warned that the time zone looked wrong.
- The page draws an error circle. The true place was inside it for 11 photos of 12, all but the Lofoten one. The size of the circle was chosen on these same photos, so on new ones it may do worse.
- There were 45 pictures with nothing to recognise: 36 mirrored copies of photos, and 9 photos of the Moon, clouds, a street lamp and so on. The page refused all 45.
- Three photos in the table (Oregon, Headlands, Alabama) were also used to tune the algorithm.

### The strip

The stars alone narrow the place down very little. All of them were above the horizon and it was night, which leaves from 4% to 30% of the Earth, and the page does not show that.

A phone is usually held without leaning left or right, so the zenith should be close to the vertical axis of the frame. On the map this gives a strip about 1,300 km wide. The page cuts it where the stars would be below the horizon, where it was not dark yet, and where people do not use the time zone of the camera clock. What is left is typically 6,000 km long, about 1.6% of the Earth.

This is a guess, and the page says so. The strip held the true place for 24 of the 27 photos. Two of the misses came from camera clocks that were 1 and 5 hours behind, and with the right time both places fall inside. In the third photo the camera leaned by 7°. I chose the width of the strip on these same photos, so on new ones it may do worse.

### Speed

In Chrome on a Mac a photo takes about a second, 5 seconds at most, and a refusal up to 11 seconds. I tested Safari in the iPhone simulator. It has not been timed on a real iPhone, and Android has not been tried.

## What it cannot do

- Find a point from stars alone, with no tilt and no horizon. Walls, poles and trees do not replace a horizon: I tried them on six photos and the answers were off by 77 to 2,136 km.
- Get the tilt back when it is gone. Snapseed erased it from one test photo, and messengers and other editors can do the same. Open “What is written in the file” to see what is left.
- Get the tilt from most cameras. Sony does not write it into photos, and Nikon encrypts it. Panasonic, Olympus and some new Canon cameras store their electronic level, and the page reads it. I checked the reading on one Panasonic photo and on made-up files, not on photos of stars.
- Use the tilt after the photo has been cropped or zoomed later. The page notices this and asks for the horizon.
- Work through clouds, from star trails, or with only a small piece of sky in the frame.

## Run it

There is nothing to install or build. Serve the folder and open http://localhost:8080:

```
python3 -m http.server 8080
```

`node --test` draws the sky for three places, checks that the page finds them within 5 km and refuses mirrored skies and noise. It also checks the strip, the camera data, the electronic level, and that a star hidden behind a wall gets no label.

The code was written by Claude Opus 5.6.

## Photos

Example photos in this repository, all [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with smaller copies for the start page: [A Coruña](https://commons.wikimedia.org/wiki/File:Cielo_A_Coru%C3%B1a_apag%C3%B3n.jpg) by Bodhiria, [Schlaubetal](https://commons.wikimedia.org/wiki/File:Naturpark_Schlaubetal_lub_2025-11-22.jpg) by Lukas Beck, [Alabama](https://commons.wikimedia.org/wiki/File:Milky_Way_Galaxy_at_Beach.jpg) by ZeeDerp.

<details>
<summary>All 27 test photos (not included here)</summary>

- [Stars and Silhouettes of Trees on the Horizon](https://commons.wikimedia.org/wiki/File:Stars_and_Silhouettes_of_Trees_on_the_Horizon.jpg), Wilson Alexander Nicklaus, CC BY-SA 4.0
- [Cielo A Coruña apagón](https://commons.wikimedia.org/wiki/File:Cielo_A_Coru%C3%B1a_apag%C3%B3n.jpg), Bodhiria, CC BY 4.0
- [Astrophotograph with International Space Station in it](https://commons.wikimedia.org/wiki/File:Astrophotograph_with_International_Space_Station_in_it.jpg), AhsanulShafinAhmed, CC0
- [Поглед на Млечен Пат од Липова Ливада](https://commons.wikimedia.org/wiki/File:%D0%9F%D0%BE%D0%B3%D0%BB%D0%B5%D0%B4_%D0%BD%D0%B0_%D0%9C%D0%BB%D0%B5%D1%87%D0%B5%D0%BD_%D0%9F%D0%B0%D1%82_%D0%BE%D0%B4_%D0%9B%D0%B8%D0%BF%D0%BE%D0%B2%D0%B0_%D0%9B%D0%B8%D0%B2%D0%B0%D0%B4%D0%B0.jpg), Kiril Simeonovski, CC BY-SA 4.0
- [Telescope and Milky Way at Headlands International Dark Sky Park MI (54703999687)](https://commons.wikimedia.org/wiki/File:Telescope_and_Milky_Way_at_Headlands_International_Dark_Sky_Park_MI_%2854703999687%29.jpg), radicalespresso from St Clair Shores, MI, Public domain
- [Milky Way -1 (50880396873)](https://commons.wikimedia.org/wiki/File:Milky_Way_-1_%2850880396873%29.jpg), Antoine Cougny, CC BY-SA 2.0
- [Starry sky2](https://commons.wikimedia.org/wiki/File:Starry_sky2.jpg), TBOE PC Ohm, CC0
- [HaMakhtesh HaGadol at Night (Astrophotography)](https://commons.wikimedia.org/wiki/File:HaMakhtesh_HaGadol_at_Night_%28Astrophotography%29.jpg), HiyoriX, CC BY-SA 4.0
- [Night skies in mountains between Ohrid and Prespa lake, Macedonia 2](https://commons.wikimedia.org/wiki/File:Night_skies_in_mountains_between_Ohrid_and_Prespa_lake,_Macedonia_2.jpg), Cepice, CC BY 4.0
- [Milky Way Galaxy at Beach](https://commons.wikimedia.org/wiki/File:Milky_Way_Galaxy_at_Beach.jpg), ZeeDerp, CC BY 4.0
- [Milky Way against treetops at Headlands International Dark Sky Park MI (54705027488)](https://commons.wikimedia.org/wiki/File:Milky_Way_against_treetops_at_Headlands_International_Dark_Sky_Park_MI_%2854705027488%29.jpg), radicalespresso from St Clair Shores, MI, Public domain
- [Naturpark Schlaubetal lub 2025-11-22](https://commons.wikimedia.org/wiki/File:Naturpark_Schlaubetal_lub_2025-11-22.jpg), Lukas Beck, CC BY 4.0
- [20210613 GTNP](https://commons.wikimedia.org/wiki/File:20210613_GTNP.jpg), Favoritenephew, CC BY 4.0
- [Cielo de estrellas con astrophotography](https://commons.wikimedia.org/wiki/File:Cielo_de_estrellas_con_astrophotography.jpg), Gari González, CC BY-SA 4.0
- [Звёздное небо у озера Айдаркуль](https://commons.wikimedia.org/wiki/File:%D0%97%D0%B2%D1%91%D0%B7%D0%B4%D0%BD%D0%BE%D0%B5_%D0%BD%D0%B5%D0%B1%D0%BE_%D1%83_%D0%BE%D0%B7%D0%B5%D1%80%D0%B0_%D0%90%D0%B9%D0%B4%D0%B0%D1%80%D0%BA%D1%83%D0%BB%D1%8C.jpg), Галиев Ярослав, CC BY-SA 4.0
- [Milky Way Galaxy at Bestbrook Mountain Resort in July 2018](https://commons.wikimedia.org/wiki/File:Milky_Way_Galaxy_at_Bestbrook_Mountain_Resort_in_July_2018.jpg), JasonHK, CC BY-SA 4.0
- [The Rising Milky Way over Uluru](https://commons.wikimedia.org/wiki/File:The_Rising_Milky_Way_over_Uluru.jpg), Eddie Yip, CC BY-SA 2.0
- [کاروانسرای دیرگچین بزرگترین کاروانسرای خشتی گچی ایران - نورپردازی با فانوس - عکاسی در شب 09](https://commons.wikimedia.org/wiki/File:%DA%A9%D8%A7%D8%B1%D9%88%D8%A7%D9%86%D8%B3%D8%B1%D8%A7%DB%8C_%D8%AF%DB%8C%D8%B1%DA%AF%DA%86%DB%8C%D9%86_%D8%A8%D8%B2%D8%B1%DA%AF%D8%AA%D8%B1%DB%8C%D9%86_%DA%A9%D8%A7%D8%B1%D9%88%D8%A7%D9%86%D8%B3%D8%B1%D8%A7%DB%8C_%D8%AE%D8%B4%D8%AA%DB%8C_%DA%AF%DA%86%DB%8C_%D8%A7%DB%8C%D8%B1%D8%A7%D9%86_-_%D9%86%D9%88%D8%B1%D9%BE%D8%B1%D8%AF%D8%A7%D8%B2%DB%8C_%D8%A8%D8%A7_%D9%81%D8%A7%D9%86%D9%88%D8%B3_-_%D8%B9%DA%A9%D8%A7%D8%B3%DB%8C_%D8%AF%D8%B1_%D8%B4%D8%A8_09.jpg), Mostafameraji, CC BY-SA 4.0
- [Folded Aurora over Mountain](https://commons.wikimedia.org/wiki/File:Folded_Aurora_over_Mountain.jpg), Eric Kilby, CC BY-SA 2.0
- [Sellicks Beach (54285854168)](https://commons.wikimedia.org/wiki/File:Sellicks_Beach_%2854285854168%29.jpg), Luke Anderson from Adelaide, Australia, CC BY 2.0
- [Comet C-2023 A3 (Tsuchinshan - ATLAS) (54075755280)](https://commons.wikimedia.org/wiki/File:Comet_C-2023_A3_%28Tsuchinshan_-_ATLAS%29_%2854075755280%29.jpg), Steve Elliott from UK, CC BY-SA 2.0
- [Binz 2021-10 061](https://commons.wikimedia.org/wiki/File:Binz_2021-10_061.jpg), Sebastian Wallroth, CC BY 4.0
- [Perseid over downtown Honolulu (29491190265)](https://commons.wikimedia.org/wiki/File:Perseid_over_downtown_Honolulu_%2829491190265%29.jpg), Daniel Ramirez from Honolulu, USA, CC BY 2.0
- [Night sky in Jordan desert, Oct 2023](https://commons.wikimedia.org/wiki/File:Night_sky_in_Jordan_desert,_Oct_2023.jpeg), adspedia, CC0
- [Starry sky during blackouts](https://commons.wikimedia.org/wiki/File:Starry_sky_during_blackouts.jpg), Oleh325, CC BY-SA 4.0
- [Noche en el Quiterio](https://commons.wikimedia.org/wiki/File:Noche_en_el_Quiterio.jpg), Olea, CC BY 4.0
- [Clear night sky at NTU (2016-08-17)](https://commons.wikimedia.org/wiki/File:Clear_night_sky_at_NTU_%282016-08-17%29.jpg), Kenrick95, CC BY-SA 4.0

</details>

## License

The code is [MIT](LICENSE). The star catalogue, constellation lines and map have [their own terms](data/LICENSES.md).
