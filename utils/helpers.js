function getColorByArticulo(a) {
  if (a <= 30) return "green";
  if (a <= 90) return "orange";
  return "red";
}

function getNombreMes(numeroMes) {
  const meses = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
  return meses[numeroMes - 1];
}

module.exports = { getColorByArticulo, getNombreMes };