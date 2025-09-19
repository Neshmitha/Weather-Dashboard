const OPENWEATHER_API_KEY = "70234289170da0d16aef3c4a39d691fe";
const GEOAPIFY_API_KEY = "714a1368778f41fc9c488a72f6247ee3";

const startLocationInput = document.getElementById("start-location-input");
const endLocationInput = document.getElementById("end-location-input");
const planRouteBtn = document.getElementById("plan-route-btn");
const startNavigationBtn = document.getElementById("start-navigation-btn");
const routeMapEl = document.getElementById("route-map");
const waypointWeatherContainer = document.getElementById("waypoint-weather-container");

// New DOM elements for start/end weather
const startWeatherCard = document.getElementById("start-weather-card");
const endWeatherCard = document.getElementById("end-weather-card");

let map;
let routeLayer;
let markers = [];
let lastRouteData = null;

const initializeMap = () => {
    map = L.map(routeMapEl).setView([0, 0], 2);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
};

const getCoords = async (location) => {
    const geocodingURL = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(location)}&apiKey=${GEOAPIFY_API_KEY}`;
    const response = await fetch(geocodingURL);
    if (!response.ok) throw new Error("Could not find coordinates for " + location);
    const data = await response.json();
    if (data.features && data.features.length > 0) {
        const [lon, lat] = data.features[0].geometry.coordinates;
        return { lat, lon, name: data.features[0].properties.formatted };
    }
    return null;
};

const getRoute = async (start, end) => {
    const routeURL = `https://api.geoapify.com/v1/routing?waypoints=${start.lat},${start.lon}|${end.lat},${end.lon}&mode=drive&apiKey=${GEOAPIFY_API_KEY}`;
    const response = await fetch(routeURL);
    if (!response.ok) throw new Error("Failed to get route from Geoapify.");
    const data = await response.json();
    return data;
};

const displayRouteOnMap = (routeData, startCoords, endCoords) => {
    if (routeLayer) map.removeLayer(routeLayer);
    markers.forEach(marker => map.removeLayer(marker));
    markers = [];

    const routeGeoJSON = routeData.features[0].geometry;
    routeLayer = L.geoJSON(routeGeoJSON, {
        style: {
            color: 'var(--main-color)',
            weight: 5,
            opacity: 0.8
        }
    }).addTo(map);

    const startMarker = L.marker([startCoords.lat, startCoords.lon]).addTo(map).bindPopup(`<b>Start:</b> ${startCoords.name}`).openPopup();
    const endMarker = L.marker([endCoords.lat, endCoords.lon]).addTo(map).bindPopup(`<b>End:</b> ${endCoords.name}`).openPopup();
    markers.push(startMarker, endMarker);

    map.fitBounds(routeLayer.getBounds());
};

const updateLocationWeatherUI = (cardElement, data, locationName) => {
    if (!data || !data.main) {
        cardElement.querySelector('.location-name').textContent = locationName;
        cardElement.querySelector('.weather-icon-small').style.display = 'none';
        cardElement.querySelector('.weather-details-small').innerHTML = "Weather unavailable.";
        return;
    }

    const rainVolume = data.rain ? (data.rain['1h'] || 0) : 0;
    const windSpeedKmH = (data.wind.speed * 3.6).toFixed(1);

    cardElement.querySelector('.location-name').textContent = data.name;
    cardElement.querySelector('.weather-icon-small').style.display = 'block';
    cardElement.querySelector('.weather-icon-small').src = `https://openweathermap.org/img/wn/${data.weather[0].icon}.png`;
    cardElement.querySelector('.weather-details-small').innerHTML = `
        <p class="temp-small">${Math.round(data.main.temp)}°C</p>
        <p class="desc-small">${data.weather[0].description}</p>
        <p>Humidity: ${data.main.humidity}%</p>
        <p>Wind: ${windSpeedKmH} km/h</p>
        <p>Clouds: ${data.clouds.all}%</p>
        <p>Rain: ${rainVolume} mm</p>
    `;
};

const getWeatherForWaypoints = async (routeData) => {
    waypointWeatherContainer.innerHTML = '';
    const routeCoordinates = routeData.features[0].geometry.coordinates;

    const waypointIndices = [];
    if (routeCoordinates.length > 1) {
        const step = Math.floor(routeCoordinates.length / 3);
        waypointIndices.push(0); 
        waypointIndices.push(step);
        waypointIndices.push(step * 2);
        waypointIndices.push(routeCoordinates.length - 1); 
    }

    const weatherData = await Promise.all(waypointIndices.map(async index => {
        const [lon, lat] = routeCoordinates[index];
        const weatherUrl = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${OPENWEATHER_API_KEY}&units=metric`;
        const res = await fetch(weatherUrl);
        return res.json();
    }));
    
    weatherData.forEach(data => {
        if (data && data.main) {
            const waypointCard = document.createElement("div");
            waypointCard.classList.add("waypoint-weather-card");
            waypointCard.innerHTML = `
                <h4>${data.name}</h4>
                <img src="https://openweathermap.org/img/wn/${data.weather[0].icon}.png" alt="Weather Icon">
                <p>Temp: ${Math.round(data.main.temp)}°C</p>
                <p>${data.weather[0].description}</p>
            `;
            waypointWeatherContainer.appendChild(waypointCard);
        }
    });
};

const planRoute = async () => {
    const startLocation = startLocationInput.value.trim();
    const endLocation = endLocationInput.value.trim();
    startNavigationBtn.style.display = 'none';
    waypointWeatherContainer.innerHTML = '<p class="initial-message">Loading weather reports...</p>';
    updateLocationWeatherUI(startWeatherCard, null, "Starting Location");
    updateLocationWeatherUI(endWeatherCard, null, "Ending Location");

    if (!startLocation || !endLocation) {
        alert("Please enter both a starting and ending location.");
        waypointWeatherContainer.innerHTML = '<p class="initial-message">Enter your start and end locations to see the weather along your route.</p>';
        return;
    }

    try {
        const startCoords = await getCoords(startLocation);
        const endCoords = await getCoords(endLocation);

        if (!startCoords || !endCoords) {
            throw new Error("Could not find coordinates for one or both locations.");
        }

        // Fetch and display weather for start and end locations
        const [startWeatherRes, endWeatherRes] = await Promise.all([
            fetch(`https://api.openweathermap.org/data/2.5/weather?lat=${startCoords.lat}&lon=${startCoords.lon}&appid=${OPENWEATHER_API_KEY}&units=metric`),
            fetch(`https://api.openweathermap.org/data/2.5/weather?lat=${endCoords.lat}&lon=${endCoords.lon}&appid=${OPENWEATHER_API_KEY}&units=metric`)
        ]);
        const startWeatherData = await startWeatherRes.json();
        const endWeatherData = await endWeatherRes.json();
        
        updateLocationWeatherUI(startWeatherCard, startWeatherData);
        updateLocationWeatherUI(endWeatherCard, endWeatherData);

        const routeData = await getRoute(startCoords, endCoords);
        if (routeData && routeData.features && routeData.features.length > 0) {
            displayRouteOnMap(routeData, startCoords, endCoords);
            await getWeatherForWaypoints(routeData);
            lastRouteData = { startCoords, endCoords };
            startNavigationBtn.style.display = 'inline-flex';
        } else {
            alert("No route found. Please check your locations.");
            waypointWeatherContainer.innerHTML = '<p class="initial-message">No route found. Please try different locations.</p>';
        }
    } catch (error) {
        console.error(error);
        alert(error.message);
        waypointWeatherContainer.innerHTML = '<p class="initial-message">An error occurred. Please try again.</p>';
    }
};

const startNavigation = () => {
    if (lastRouteData) {
        const { lat: startLat, lon: startLon } = lastRouteData.startCoords;
        const { lat: endLat, lon: endLon } = lastRouteData.endCoords;
        const googleMapsUrl = `https://www.google.com/maps/dir/${startLat},${startLon}/${endLat},${endLon}`;
        window.open(googleMapsUrl, '_blank');
    } else {
        alert("Please plan a route first.");
    }
};

// Event Listeners
planRouteBtn.addEventListener("click", planRoute);
startNavigationBtn.addEventListener("click", startNavigation);

// Initial map setup
document.addEventListener('DOMContentLoaded', () => {
    initializeMap();
});