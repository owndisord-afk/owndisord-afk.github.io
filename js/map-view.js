function loadCities(){
  var frame=$('citiesFrame');
  if(frame && !frame.dataset.loaded){
    frame.src='./map.html';
    frame.dataset.loaded='1';
  }
}
