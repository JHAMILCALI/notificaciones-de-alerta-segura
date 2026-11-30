// Migración de datos PostgreSQL -> FRANCODB/JHAMIL.
// Requiere pgJDBC, ojdbc11 y oraclepki en el classpath. No guarda contraseñas.
// El destino debe estar vacío. Todas las filas se comprueban antes del COMMIT.

import java.io.Console;
import java.net.URI;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.Set;

public final class MigrateData {
  private static final List<String> TABLES = List.of(
      "User", "Session", "Draft", "ClavePublica", "AlertaPublicada",
      "EventoAlerta", "EstadoAlerta", "AuditLog");
  private static final Set<String> DATE_COLUMNS = Set.of(
      "createdAt", "updatedAt", "lastSeenAt", "expiresAt", "revokedAt",
      "occurredAt", "publishedAt", "emitidaEn", "expiraEn", "creadoEn");
  private static final Set<String> NUMERIC_COLUMNS = Set.of(
      "vigenciaHoras", "seq", "secuencia", "versionRegistro");
  private static final String ZERO_MAC = "0".repeat(64);

  private record SourceConnection(String url, Properties properties) {}
  private record DataRow(String key, byte[][] values) {}

  public static void main(String[] args) throws Exception {
    boolean verifyOnly = args.length == 1 && "--verify".equals(args[0]);
    if (args.length > 1 || (args.length == 1 && !verifyOnly))
      throw new IllegalArgumentException("Uso: MigrateData [--verify]");
    Console console = System.console();
    if (console == null) throw new IllegalStateException("Se necesita una terminal interactiva");
    SourceConnection source = sourceConnection();
    char[] password = console.readPassword("Contraseña de JHAMIL: ");
    Properties oracle = new Properties();
    oracle.setProperty("user", "JHAMIL");
    oracle.setProperty("password", new String(password));
    Arrays.fill(password, '\0');
    String wallet = "C:/Users/ASUS_TUF/Downloads/Wallet_FRANCODB";
    try (Connection pg = DriverManager.getConnection(source.url(), source.properties());
         Connection db = DriverManager.getConnection(
             "jdbc:oracle:thin:@francodb_low?TNS_ADMIN=" + wallet, oracle)) {
      source.properties().remove("password");
      oracle.remove("password");
      if (!"JHAMIL".equals(singleString(db, "SELECT USER FROM DUAL")))
        throw new IllegalStateException("La conexión Oracle no pertenece a JHAMIL");
      pg.setTransactionIsolation(Connection.TRANSACTION_REPEATABLE_READ);
      pg.setReadOnly(true);
      pg.setAutoCommit(false);
      db.setAutoCommit(false);
      Map<String, List<String>> columns = new HashMap<>();
      for (String table : TABLES) {
        columns.put(table, columns(pg, table));
        long pgCount = count(pg, table), oracleCount = count(db, table);
        System.out.printf("%s: PostgreSQL=%d Oracle=%d%n", table, pgCount, oracleCount);
        if (!verifyOnly && oracleCount != 0)
          throw new IllegalStateException("Oracle ya contiene filas en " + table);
      }
      verifySourcePayloads(pg);
      verifySourceAudit(pg);
      if (verifyOnly) {
        verifyCopies(pg, db, columns);
        pg.rollback();
        db.rollback();
        System.out.println("Verificación independiente completada sin cambios.");
        return;
      }
      System.out.println("Origen validado; comenzando copia transaccional.");
      try {
        copy(pg, db, "User", columns.get("User"), "createdById");
        restoreLink(pg, db, "User", "createdById");
        copy(pg, db, "Session", columns.get("Session"), null);
        copy(pg, db, "Draft", columns.get("Draft"), "alertaId");
        copy(pg, db, "ClavePublica", columns.get("ClavePublica"), null);
        copy(pg, db, "AlertaPublicada", columns.get("AlertaPublicada"), null);
        restoreLink(pg, db, "Draft", "alertaId");
        copy(pg, db, "EventoAlerta", columns.get("EventoAlerta"), null);
        copy(pg, db, "EstadoAlerta", columns.get("EstadoAlerta"), null);
        copy(pg, db, "AuditLog", columns.get("AuditLog"), null);
        verifyCopies(pg, db, columns);
        db.commit();
        System.out.println("COMMIT Oracle completado.");
        for (String table : TABLES) {
          if (count(pg, table) != count(db, table))
            throw new IllegalStateException("Conteo posterior al COMMIT diferente en " + table);
        }
        System.out.println("Migración de datos confirmada y conteos finales verificados.");
      } catch (Exception error) {
        db.rollback();
        System.err.println("ROLLBACK Oracle por error: " + error.getMessage());
        throw error;
      } finally {
        pg.rollback();
      }
    }
  }

  private static void verifyCopies(Connection pg, Connection db,
                                   Map<String, List<String>> columns) throws Exception {
    for (String table : TABLES) {
      long expected = count(pg, table), actual = count(db, table);
      if (expected != actual) throw new IllegalStateException(table + ": conteo diferente");
      String a = digest(pg, table, columns.get(table));
      String b = digest(db, table, columns.get(table));
      if (!a.equals(b)) throw new IllegalStateException(table + ": datos diferentes: " +
          firstDifference(pg, db, table, columns.get(table)));
      System.out.printf("%s: %d filas, SHA-256 de contenido %s%n", table, actual, a);
    }
  }

  private static SourceConnection sourceConnection() throws Exception {
    String value = Files.readAllLines(Path.of(".env"), StandardCharsets.UTF_8).stream()
        .filter(line -> line.startsWith("DATABASE_MIGRATION_URL="))
        .map(line -> line.substring("DATABASE_MIGRATION_URL=".length()).trim())
        .findFirst().orElseThrow(() -> new IllegalStateException("Falta DATABASE_MIGRATION_URL"));
    if ((value.startsWith("\"") && value.endsWith("\"")) ||
        (value.startsWith("'") && value.endsWith("'"))) value = value.substring(1, value.length() - 1);
    URI uri = URI.create(value);
    String[] userInfo = uri.getUserInfo().split(":", 2);
    Properties props = new Properties();
    props.setProperty("user", userInfo[0]);
    props.setProperty("password", userInfo[1]);
    return new SourceConnection("jdbc:postgresql://" + uri.getHost() + ":" + uri.getPort() + uri.getPath(), props);
  }

  private static List<String> columns(Connection pg, String table) throws SQLException {
    try (Statement st = pg.createStatement();
         ResultSet rs = st.executeQuery("SELECT * FROM " + quote(table) + " WHERE 1=0")) {
      ResultSetMetaData md = rs.getMetaData();
      List<String> out = new ArrayList<>();
      for (int i = 1; i <= md.getColumnCount(); i++) out.add(md.getColumnName(i));
      return out;
    }
  }

  private static void copy(Connection pg, Connection db, String table,
                           List<String> columns, String deferredColumn) throws SQLException {
    String names = String.join(",", columns.stream().map(MigrateData::quote).toList());
    String order = "AuditLog".equals(table) ? "seq" : "ClavePublica".equals(table) ? "keyId" : "id";
    String select = "SELECT " + names + " FROM " + quote(table) + " ORDER BY " + quote(order);
    String insert = "INSERT INTO " + quote(table) + " (" + names + ") VALUES (" +
        String.join(",", java.util.Collections.nCopies(columns.size(), "?")) + ")";
    int copied = 0;
    try (Statement read = pg.createStatement(); ResultSet rows = read.executeQuery(select);
         PreparedStatement write = db.prepareStatement(insert)) {
      while (rows.next()) {
        for (int i = 0; i < columns.size(); i++) {
          if (columns.get(i).equals(deferredColumn)) write.setObject(i + 1, null);
          else bind(rows, write, i + 1, columns.get(i));
        }
        write.executeUpdate();
        copied++;
      }
    }
    System.out.printf("Copiadas %s: %d%n", table, copied);
  }

  private static void bind(ResultSet rows, PreparedStatement write, int index,
                           String column) throws SQLException {
    if (rows.getObject(index) == null) { write.setObject(index, null); return; }
    if ("payloadCanonico".equals(column)) write.setBytes(index, rows.getBytes(index));
    else if (DATE_COLUMNS.contains(column))
      write.setObject(index, rows.getObject(index, OffsetDateTime.class));
    else if (NUMERIC_COLUMNS.contains(column)) write.setBigDecimal(index, rows.getBigDecimal(index));
    else write.setString(index, rows.getString(index));
  }

  private static void restoreLink(Connection pg, Connection db, String table,
                                  String column) throws SQLException {
    String select = "SELECT \"id\", " + quote(column) + " FROM " + quote(table) +
        " WHERE " + quote(column) + " IS NOT NULL";
    String update = "UPDATE " + quote(table) + " SET " + quote(column) + "=? WHERE \"id\"=?";
    int linked = 0;
    try (Statement read = pg.createStatement(); ResultSet rows = read.executeQuery(select);
         PreparedStatement write = db.prepareStatement(update)) {
      while (rows.next()) {
        write.setString(1, rows.getString(2));
        write.setString(2, rows.getString(1));
        if (write.executeUpdate() != 1) throw new IllegalStateException("Enlace no actualizado en " + table);
        linked++;
      }
    }
    System.out.printf("Restaurados %s.%s: %d%n", table, column, linked);
  }

  private static String digest(Connection connection, String table,
                               List<String> columns) throws Exception {
    MessageDigest sha = MessageDigest.getInstance("SHA-256");
    for (DataRow row : readRows(connection, table, columns)) {
      for (byte[] bytes : row.values()) {
        sha.update(ByteBuffer.allocate(4).putInt(bytes == null ? -1 : bytes.length).array());
        if (bytes != null) sha.update(bytes);
      }
    }
    return HexFormat.of().formatHex(sha.digest());
  }

  private static String firstDifference(Connection pg, Connection db, String table,
                                        List<String> columns) throws Exception {
    List<DataRow> a = readRows(pg, table, columns);
    List<DataRow> b = readRows(db, table, columns);
    for (int row = 0; row < Math.min(a.size(), b.size()); row++) {
      if (!a.get(row).key().equals(b.get(row).key()))
        return "clave distinta en fila " + (row + 1);
      for (int i = 0; i < columns.size(); i++) {
        byte[] left = a.get(row).values()[i];
        byte[] right = b.get(row).values()[i];
        if (!Arrays.equals(left, right)) {
          String detail = "fila=" + (row + 1) + " columna=" + columns.get(i) +
              " origenBytes=" + (left == null ? -1 : left.length) +
              " destinoBytes=" + (right == null ? -1 : right.length);
          if (DATE_COLUMNS.contains(columns.get(i)))
            detail += " origenEpochMs=" + (left == null ? "NULL" : new String(left, StandardCharsets.UTF_8)) +
                " destinoEpochMs=" + (right == null ? "NULL" : new String(right, StandardCharsets.UTF_8));
          return detail;
        }
      }
    }
    return a.size() == b.size() ? "No se localizó diferencia" : "Conteo de filas distinto";
  }

  private static List<DataRow> readRows(Connection connection, String table,
                                        List<String> columns) throws SQLException {
    List<DataRow> out = new ArrayList<>();
    String names = String.join(",", columns.stream().map(MigrateData::quote).toList());
    String key = "ClavePublica".equals(table) ? "keyId" : "id";
    try (Statement st = connection.createStatement();
         ResultSet rows = st.executeQuery("SELECT " + names + " FROM " + quote(table))) {
      while (rows.next()) {
        byte[][] values = new byte[columns.size()][];
        for (int i = 0; i < columns.size(); i++)
          values[i] = normalized(rows, i + 1, columns.get(i));
        out.add(new DataRow(rows.getString(columns.indexOf(key) + 1), values));
      }
    }
    out.sort(Comparator.comparing(DataRow::key));
    return out;
  }

  private static byte[] normalized(ResultSet rows, int index, String column) throws SQLException {
    if (rows.getObject(index) == null) return null;
    if ("payloadCanonico".equals(column)) return rows.getBytes(index);
    String value;
    if (DATE_COLUMNS.contains(column))
      value = Long.toString(rows.getObject(index, OffsetDateTime.class).toInstant().toEpochMilli());
    else if (NUMERIC_COLUMNS.contains(column))
      value = rows.getBigDecimal(index).toBigIntegerExact().toString();
    else value = rows.getString(index);
    return value.getBytes(StandardCharsets.UTF_8);
  }

  private static void verifySourcePayloads(Connection pg) throws Exception {
    for (String table : List.of("AlertaPublicada", "EventoAlerta", "EstadoAlerta")) {
      String hashColumn = "EventoAlerta".equals(table) ? "hashEvento" : "hashPayload";
      String sql = "SELECT \"payloadCanonico\", " + quote(hashColumn) + " FROM " + quote(table);
      try (Statement st = pg.createStatement(); ResultSet rows = st.executeQuery(sql)) {
        while (rows.next()) {
          byte[] bytes = rows.getBytes(1);
          if (bytes.length > 8192) throw new IllegalStateException(table + ": payload >8192 bytes");
          String actual = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
          if (!actual.equals(rows.getString(2)))
            throw new IllegalStateException(table + ": SHA-256 de origen inválido");
        }
      }
    }
    System.out.println("SHA-256 de documentos firmados validado en PostgreSQL.");
  }

  private static void verifySourceAudit(Connection pg) throws SQLException {
    try (Statement st = pg.createStatement(); ResultSet rows = st.executeQuery(
        "SELECT COUNT(*), COUNT(*) FILTER (WHERE \"mac\" IS NOT NULL), " +
        "COUNT(*) FILTER (WHERE \"action\"='AUDIT_CHAIN_GENESIS') FROM \"AuditLog\"")) {
      rows.next();
      if (rows.getLong(1) > 0 && rows.getLong(3) != 1)
        throw new IllegalStateException("La auditoría origen no tiene exactamente una fila génesis");
      System.out.printf("Auditoría: %d filas, %d enlazadas, %d génesis%n",
          rows.getLong(1), rows.getLong(2), rows.getLong(3));
    }
  }

  private static long count(Connection db, String table) throws SQLException {
    try (Statement st = db.createStatement(); ResultSet rs = st.executeQuery(
        "SELECT COUNT(*) FROM " + quote(table))) { rs.next(); return rs.getLong(1); }
  }

  private static String singleString(Connection db, String sql) throws SQLException {
    try (Statement st = db.createStatement(); ResultSet rs = st.executeQuery(sql)) {
      rs.next(); return rs.getString(1);
    }
  }

  private static String quote(String name) { return "\"" + name + "\""; }
}
