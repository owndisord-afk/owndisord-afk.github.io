function loadCities(id){
  var frame=$('citiesFrame');
  var url='./map.html'+(/^city-\d+(?:-\d+)?$/.test(id||'') ? '#'+id : '');
  var destination=new URL(url,location.href);
  var current=frame.contentWindow.location;
  if(current.pathname!==destination.pathname) frame.src=url;
  else if(current.hash!==destination.hash) current.replace(destination.href);
  else if(id) frame.contentWindow.showMapDestination?.();
}
