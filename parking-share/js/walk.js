// Links that hand the car's spot to a map app as a walking route.
// Naver starts from the current location by default; Kakao's docs don't
// promise that, so the start is passed whenever it is known.
// Google has no walking routes in Korea yet (checked 2026-12, expected in 2027),
// so it only shows the spot. Once it does, use:
// https://www.google.com/maps/dir/?api=1&destination=LAT%2CLNG&travelmode=walking

export function walkLinks(car, { name, page, from = null }) {
  const site = page.split(/[?#]/)[0]; // the hash holds the household code
  return [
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
    {
      id: 'google',
      label: '구글 지도 (차 위치만)',
      url: `https://www.google.com/maps/search/?api=1&query=${car.lat}%2C${car.lng}`,
    },
  ];
}
