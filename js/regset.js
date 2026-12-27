var map = L.map('map');
var geojsonIcon = L.icon({
  iconUrl: 'img/mar2.png',
  iconSize: [25, 37],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  tooltipAnchor: [16, -28],
});

// Adicione uma camada de grupo para os marcadores
var markersLayer = L.layerGroup().addTo(map);

function getRandomColor() {
  var letters = '0123456789ABCDEF';
  var color = '#';
  for (var i = 0; i < 6; i++) {
    color += letters[Math.floor(Math.random() * 16)];
  }
  return color;
}

function initializeMap(userLatLng) {
  map.setView(userLatLng, 14);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: 'Dados do mapa © Contribuidores do OpenStreetMap'
  }).addTo(map);

  fetch("data/regset.geojson")
    .then(response => response.json())
    .then(data => {
      var polygonsLayer = L.geoJSON(data, {
        style: function(feature) {
          return {
            fillColor: getRandomColor(),
            weight: 2,
            opacity: 1,
            color: 'white',
            fillOpacity: 0.5
          };
        }
      }).addTo(map);

      polygonsLayer.eachLayer(function(layer) {
        layer.setStyle({
          fillColor: getRandomColor()
        });
      });

      polygonsLayer.on('click', function (event) {
        markersLayer.clearLayers();

        var clickedPolygon = event.layer.feature;
        var markerCoordinates = clickedPolygon.properties.markerCoordinates;

        if (markerCoordinates) {
          markerCoordinates.forEach(markerInfo => {
            var markerLatlng = L.latLng(markerInfo.geometry.coordinates[1], markerInfo.geometry.coordinates[0]);

            var iconUrl;
            if (markerInfo.properties.tipo === "in") {
              iconUrl = 'img/in.png';
            } else if (markerInfo.properties.tipo === "out") {
              iconUrl = 'img/out.png';
            } else {
              iconUrl = 'img/mar2_vrp.png';
            }

            var markerIcon = L.icon({
              iconUrl: iconUrl,
              iconSize: [25, 37],
              iconAnchor: [12, 41],
              popupAnchor: [1, -34],
              tooltipAnchor: [16, -28],
            });

            var markerPopupContent = "Endereço: " + markerInfo.properties.endereço + "<br>" +
              "Observações: " + markerInfo.properties.observações + "<br>" +
              "<button class='route-btn' data-lat='" + markerInfo.geometry.coordinates[1] + "' data-lng='" + markerInfo.geometry.coordinates[0] + "'>Rota</button>";

            var markerOptions = {
              icon: markerIcon,
              title: markerInfo.properties.endereco,
              riseOnHover: true
            };

            var newMarker = L.marker(markerLatlng, markerOptions).addTo(markersLayer);
            newMarker.bindPopup(markerPopupContent);
          });
        }

        var polygonPopupContent = "Perímetro do Registro<br>" +
          "Setor: " + clickedPolygon.properties.endereço + "<br>" +
          "Observações: " + clickedPolygon.properties.observações;

        L.popup()
          .setLatLng(event.latlng)
          .setContent(polygonPopupContent)
          .openOn(map);
      });
    });
}

function requestLocation() {
  if ('geolocation' in navigator) {
    navigator.geolocation.getCurrentPosition(function (position) {
      var userLatLng = L.latLng(position.coords.latitude, position.coords.longitude);
      initializeMap(userLatLng);
    }, function (error) {
      console.error("Erro ao obter a localização:", error);
      var defaultLatLng = L.latLng(-16.6869, -49.2648);
      initializeMap(defaultLatLng);
    });
  } else {
    console.error("Navegador não suporta geolocalização");
    var defaultLatLng = L.latLng(-16.6869, -49.2648);
    initializeMap(defaultLatLng);
  }
}

document.addEventListener('DOMContentLoaded', function () {
  requestLocation();

  // Defina o ícone para o botão de navegação para outra página
  var nextPageIcon = L.icon({
    iconUrl: 'img/in.png', // Substitua pelo caminho do seu ícone
    iconSize: [36, 44], // Tamanho do ícone
    iconAnchor: [16, 32] // Âncora do ícone
  });

  // Crie um botão de controle para navegar para outra página
  var nextPageControl = L.Control.extend({
    options: {
      position: 'topleft' // Posição do botão no mapa
    },

    onAdd: function(map) {
      var container = L.DomUtil.create('div', 'leaflet-bar leaflet-control'); // Cria o contêiner do botão
      var button = L.DomUtil.create('a', '', container); // Cria o botão dentro do contêiner
      button.style.background = ""; // Cor do botão
      button.href = "index.html"; // URL da página para onde você deseja navegar
      button.title = "ver setores e seu registros"; // Título do botão (opcional)
      button.innerHTML = '<img src="img/i2.png" width="30" height="30">'; // Define o ícone do botão

      // Adicione um evento de clique para o botão
      L.DomEvent.on(button, 'click', L.DomEvent.stop)
                .on(button, 'click', function() {
                  window.location.href = button.href; // Navega para a página quando o botão é clicado
                });

      return container; // Retorna o contêiner do botão
    }
  });

  // Adicione o botão de controle ao mapa
  map.addControl(new nextPageControl());
});

L.control.locate({
  position: 'topleft',
  drawCircle: false,
  follow: false,
  setView: 'once',
  strings: {
    title: "Mostrar minha localização"
  }
}).addTo(map);

// Adicionando um listener de eventos que escuta cliques nos botões "Rota"
document.addEventListener('click', function (e) {
    if (e.target && e.target.classList.contains('route-btn')) {
        // Obtendo as coordenadas do marcador associado ao botão
        var markerLat = parseFloat(e.target.dataset.lat);
        var markerLng = parseFloat(e.target.dataset.lng);
        // Abrindo o Google Maps com as coordenadas do marcador
        openGoogleMaps(markerLat, markerLng);
    }
});

function openGoogleMaps(lat, lng) {
    var url = "https://www.google.com/maps/dir/?api=1&destination=" + lat + "," + lng;
    window.open(url, '_blank');
}
