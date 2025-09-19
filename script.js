const OPENWEATHER_API_KEY = "70234289170da0d16aef3c4a39d691fe";

const cityInput = document.getElementById("city-input");
const searchBtn = document.getElementById("search-btn");
const locationBtn = document.getElementById("location-btn");
const downloadReportBtn = document.getElementById("download-report-btn");

const cityNameEl = document.querySelector(".city-name");
const dateEl = document.querySelector(".date");
const weatherIconEl = document.getElementById("weather-icon");
const temperatureEl = document.querySelector(".temperature");
const descriptionEl = document.querySelector(".description");
const feelsLikeEl = document.querySelector(".feels-like");
const humidityEl = document.querySelector(".humidity");
const windSpeedEl = document.querySelector(".wind-speed");
const uvIndexEl = document.querySelector(".uv-index");
const forecastContainer = document.querySelector(".forecast-cards");

const fetchWeather = async (query, type = 'city') => {
    try {
        let weatherURL;
        let forecastURL;
        
        if (type === 'city') {
            weatherURL = `https://api.openweathermap.org/data/2.5/weather?q=${query}&appid=${OPENWEATHER_API_KEY}&units=metric`;
            forecastURL = `https://api.openweathermap.org/data/2.5/forecast?q=${query}&appid=${OPENWEATHER_API_KEY}&units=metric`;
        } else if (type === 'coords') {
            weatherURL = `https://api.openweathermap.org/data/2.5/weather?lat=${query.lat}&lon=${query.lon}&appid=${OPENWEATHER_API_KEY}&units=metric`;
            forecastURL = `https://api.openweathermap.org/data/2.5/forecast?lat=${query.lat}&lon=${query.lon}&appid=${OPENWEATHER_API_KEY}&units=metric`;
        }

        const [weatherRes, forecastRes] = await Promise.all([
            fetch(weatherURL),
            fetch(forecastURL)
        ]);

        if (!weatherRes.ok || !forecastRes.ok) {
            throw new Error("Location not found or API error.");
        }

        const weatherData = await weatherRes.json();
        const forecastData = await forecastRes.json();

        updateWeatherUI(weatherData);
        updateForecastUI(forecastData);
        updateBackground(weatherData.weather[0].main);

        // Store data for download functionality
        localStorage.setItem('currentWeatherData', JSON.stringify(weatherData));
        localStorage.setItem('forecastData', JSON.stringify(forecastData));

    } catch (error) {
        console.error("Error fetching weather:", error);
        alert(error.message);
    }
};

const updateWeatherUI = (data) => {
    cityNameEl.textContent = `${data.name}, ${data.sys.country}`;
    dateEl.textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    weatherIconEl.src = `https://openweathermap.org/img/wn/${data.weather[0].icon}@4x.png`;
    temperatureEl.innerHTML = `${Math.round(data.main.temp)}&deg;C`;
    descriptionEl.textContent = data.weather[0].description;
    feelsLikeEl.textContent = `Feels like: ${Math.round(data.main.feels_like)}°C`;
    humidityEl.textContent = `${data.main.humidity}%`;
    windSpeedEl.textContent = `${(data.wind.speed * 3.6).toFixed(1)} km/h`;
    
    // UV index is not in this API, setting to N/A
    uvIndexEl.textContent = "N/A"; 
};

const updateForecastUI = (data) => {
    forecastContainer.innerHTML = '';
    const dailyForecasts = data.list.filter(item => item.dt_txt.includes("12:00:00"));

    dailyForecasts.forEach(forecast => {
        const forecastCard = document.createElement("div");
        forecastCard.classList.add("forecast-card");
        forecastCard.innerHTML = `
            <h4>${new Date(forecast.dt * 1000).toLocaleDateString('en-US', { weekday: 'short' })}</h4>
            <img src="https://openweathermap.org/img/wn/${forecast.weather[0].icon}.png" alt="Weather Icon">
            <p>Temp: ${Math.round(forecast.main.temp)}&deg;C</p>
            <p>${forecast.weather[0].description}</p>
        `;
        forecastContainer.appendChild(forecastCard);
    });
};

const updateBackground = (weatherCondition) => {
    let bgImage = 'https://source.unsplash.com/1600x900/?';
    switch (weatherCondition.toLowerCase()) {
        case 'clear':
            bgImage += 'sunny-sky';
            break;
        case 'clouds':
            bgImage += 'cloudy-sky';
            break;
        case 'rain':
        case 'drizzle':
            bgImage += 'rainy-day';
            break;
        case 'snow':
            bgImage += 'snowy-landscape';
            break;
        case 'thunderstorm':
            bgImage += 'thunderstorm-sky';
            break;
        default:
            bgImage += 'nature-sky';
            break;
    }
    document.body.style.backgroundImage = `url('${bgImage}')`;
};

// Download weather report logic
const generateReport = () => {
    const weatherData = JSON.parse(localStorage.getItem('currentWeatherData'));
    const forecastData = JSON.parse(localStorage.getItem('forecastData'));

    if (!weatherData || !forecastData) {
        alert("No weather data to download. Please fetch weather first.");
        return;
    }

    let reportContent = `
    Perfect Weather Report
    ---------------------
    Location: ${weatherData.name}, ${weatherData.sys.country}
    Date: ${new Date().toLocaleDateString()}
    
    Current Conditions:
    Temperature: ${Math.round(weatherData.main.temp)}°C
    Description: ${weatherData.weather[0].description}
    Feels Like: ${Math.round(weatherData.main.feels_like)}°C
    Humidity: ${weatherData.main.humidity}%
    Wind Speed: ${(weatherData.wind.speed * 3.6).toFixed(1)} km/h
    
    5-Day Forecast:
    `;

    const dailyForecasts = forecastData.list.filter(item => item.dt_txt.includes("12:00:00"));
    dailyForecasts.forEach(forecast => {
        reportContent += `
    Date: ${new Date(forecast.dt * 1000).toLocaleDateString()}
    Temp: ${Math.round(forecast.main.temp)}°C
    Description: ${forecast.weather[0].description}
    `;
    });

    const blob = new Blob([reportContent], { type: 'text/plain' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `weather_report_${weatherData.name}.txt`;
    link.click();
    URL.revokeObjectURL(link.href);
};

// Event Listeners
searchBtn.addEventListener("click", () => {
    const city = cityInput.value.trim();
    if (city) {
        fetchWeather(city, 'city');
    } else {
        alert("Please enter a city name.");
    }
});

locationBtn.addEventListener("click", () => {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(position => {
            const lat = position.coords.latitude;
            const lon = position.coords.longitude;
            fetchWeather({ lat, lon }, 'coords');
        }, () => {
            alert("Geolocation failed. Please enter a city manually.");
        });
    } else {
        alert("Geolocation is not supported by your browser.");
    }
});

downloadReportBtn.addEventListener('click', generateReport);

// Initial load
//fetchWeather("New York", 'city');