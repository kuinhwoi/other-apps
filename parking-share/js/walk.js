// Links that hand the car's spot to a map app as a walking route.
// Naver and Apple start from the current location by default; Kakao's docs
// don't promise that, so the start is passed whenever it is known.

export function walkLinks(car, { name, page, from = null, ios = false }) {
  const site = page.split(/[?#]/)[0]; // the hash holds the household code
  const links = [
    {
      id: 'naver',
      label: '네이버 지도',
      url: `nmap://route/walk?dlat=${car.lat}&dlng=${car.lng}&dname=${encodeURIComponent(name)}&appname=${encodeURIComponent(site)}`,
    },
    {
      id: 'kakao',
      label: '카카오맵',
      url: `kakaomap://route?${from ? `sp=${from.lat},${from.lng}&` : ''}ep=${car.lat},${car.lng}&by=foot`,
    },
  ];
  if (ios) links.push({ id: 'apple', label: '애플 지도', url: `https://maps.apple.com/?daddr=${car.lat},${car.lng}&dirflg=w` });
  return links;
}
