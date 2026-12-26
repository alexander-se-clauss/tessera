package tessera.tile.backend.editor.model;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import java.util.List;

@Converter
public class PlacedEnemyListJsonConverter implements AttributeConverter<List<PlacedEnemyData>, String> {

    @Override
    public String convertToDatabaseColumn(List<PlacedEnemyData> attribute) {
        return JsonSupport.writeValue(attribute == null ? List.of() : attribute);
    }

    @Override
    public List<PlacedEnemyData> convertToEntityAttribute(String dbData) {
        return dbData == null ? List.of() : JsonSupport.readValue(dbData, JsonSupport.PLACED_ENEMY_LIST);
    }
}
