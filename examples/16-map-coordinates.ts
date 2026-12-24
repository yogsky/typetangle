// The map library was replaced. The old one used [lng, lat] pairs, the new one takes named coordinates.
// The pairs are still in the city list, in the saved markers and in a helper.

interface LatLng {
  lat: number;
  lng: number;
}
interface MapBounds {
  southWest: LatLng;
  northEast: LatLng;
}

const visibleAreas: MapBounds[] = [];
function fitBounds(bounds: MapBounds) {
  visibleAreas.push(bounds);
}

type LngLat = [lng: number, lat: number];
interface City {
  name: string;
  southWest: LngLat;
  northEast: LngLat;
}

const berlin: City = { name: "Berlin", southWest: [13.09, 52.34], northEast: [13.76, 52.68] };

export function showBerlin() {
  fitBounds(berlin);
}

export function centerOf({ southWest, northEast }: MapBounds): LatLng {
  return [(southWest.lng + northEast.lng) / 2, (southWest.lat + northEast.lat) / 2];
}

interface Marker {
  title: string;
  position: LngLat;
}

export const markerLabel = (marker: Marker) => `${marker.title} (${marker.position.lat}, ${marker.position.lng})`;

export function addMarker(title: string, clicked: LatLng): Marker {
  return { title, position: { lng: clicked.lng, lat: clicked.lat } };
}
