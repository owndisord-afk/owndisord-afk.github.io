if('serviceWorker' in navigator){
  window.addEventListener('load',function(){
    navigator.serviceWorker.register('./sw.js').catch(function(error){
      console.warn('Не удалось включить загрузку сайта без сети.',error);
    });
  });
}
