function validMapDestination(id){return /^city-[0-4](?:-(?:[0-9]+|new-[A-Za-z0-9_-]{1,40}))?$/.test(id||'');}
window.campaignMapNavigate=function(id){
  if(!validMapDestination(id))return;
  const hash='#cities/'+id;
  if(location.hash===hash)loadCities(id);
  else location.hash=hash;
};
function loadCities(id){
  var frame=$('citiesFrame');
  var target=validMapDestination(id)?id:'';
  var url='./map.html'+(target?'#'+target:'');
  var destination=new URL(url,location.href);
  var current=frame.contentWindow.location;
  if(current.pathname!==destination.pathname){frame.src=url;return;}
  if(target&&current.hash!==destination.hash) current.replace(destination.href);
  else if(target) frame.contentWindow.showMapDestination?.(target);
  frame.contentWindow.syncMapSession?.();
}
